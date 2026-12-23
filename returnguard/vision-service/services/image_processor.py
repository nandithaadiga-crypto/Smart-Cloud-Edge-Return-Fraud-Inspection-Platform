"""
Image processing utilities for the Vision Service.

Implements real PIL / numpy computations:
  - Colour histogram similarity (normalised cross-correlation)
  - Structural score via edge-map comparison
  - Colour-feature extraction
"""
from __future__ import annotations

import io
from typing import Dict

import numpy as np
from PIL import Image, ImageFilter


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------
_TARGET_SIZE = (224, 224)
_HIST_BINS = 64  # bins per channel


def _load_and_resize(img_bytes: bytes) -> Image.Image:
    """Load image bytes, convert to RGB, and resize to target dimensions."""
    img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    img = img.resize(_TARGET_SIZE, Image.LANCZOS)
    return img


def _rgb_histogram(img: Image.Image) -> np.ndarray:
    """
    Compute a concatenated R-G-B histogram (3 × HIST_BINS values) normalised
    so that it sums to 1.
    """
    arr = np.asarray(img, dtype=np.uint8)
    hists = []
    for channel in range(3):
        h, _ = np.histogram(arr[:, :, channel], bins=_HIST_BINS, range=(0, 256))
        hists.append(h.astype(np.float64))
    hist = np.concatenate(hists)
    total = hist.sum()
    if total > 0:
        hist /= total
    return hist


def _normalised_cross_correlation(h1: np.ndarray, h2: np.ndarray) -> float:
    """
    Compute the normalised cross-correlation between two histograms.
    Returns a value in [0, 1] where 1 means identical distributions.
    """
    mu1, mu2 = h1.mean(), h2.mean()
    num = np.sum((h1 - mu1) * (h2 - mu2))
    denom = np.sqrt(np.sum((h1 - mu1) ** 2) * np.sum((h2 - mu2) ** 2))
    if denom < 1e-10:
        # Both histograms are uniform; treat as identical
        return 1.0
    corr = num / denom
    # Map [-1, 1] → [0, 1]
    return float(np.clip((corr + 1.0) / 2.0, 0.0, 1.0))


def _edge_map(img: Image.Image) -> np.ndarray:
    """
    Convert image to greyscale, apply a Sobel-like edge filter, and return a
    normalised float array.
    """
    grey = img.convert("L")
    # Use PIL's built-in FIND_EDGES (Laplacian-based)
    edges = grey.filter(ImageFilter.FIND_EDGES)
    arr = np.asarray(edges, dtype=np.float64)
    max_val = arr.max()
    if max_val > 0:
        arr /= max_val
    return arr


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------
def compute_histogram_similarity(img1_bytes: bytes, img2_bytes: bytes) -> float:
    """
    Compute colour histogram similarity between two images.

    Returns a float in [0, 1]; higher means more similar colour distribution.
    """
    img1 = _load_and_resize(img1_bytes)
    img2 = _load_and_resize(img2_bytes)
    h1 = _rgb_histogram(img1)
    h2 = _rgb_histogram(img2)
    return _normalised_cross_correlation(h1, h2)


def compute_structural_score(img1_bytes: bytes, img2_bytes: bytes) -> float:
    """
    Compute a structural similarity proxy by comparing edge maps.

    Uses normalised cross-correlation on edge magnitude arrays.
    Returns a float in [0, 1].
    """
    img1 = _load_and_resize(img1_bytes)
    img2 = _load_and_resize(img2_bytes)
    e1 = _edge_map(img1).flatten()
    e2 = _edge_map(img2).flatten()
    # Normalised cross-correlation on flat vectors
    mu1, mu2 = e1.mean(), e2.mean()
    num = np.sum((e1 - mu1) * (e2 - mu2))
    denom = np.sqrt(np.sum((e1 - mu1) ** 2) * np.sum((e2 - mu2) ** 2))
    if denom < 1e-10:
        return 1.0
    corr = num / denom
    return float(np.clip((corr + 1.0) / 2.0, 0.0, 1.0))


def extract_color_features(img_bytes: bytes) -> Dict[str, float]:
    """
    Extract per-channel colour statistics from an image.

    Returns a dict with mean and std for R, G, B channels.
    """
    img = _load_and_resize(img_bytes)
    arr = np.asarray(img, dtype=np.float64)
    features: Dict[str, float] = {}
    channel_names = ["r", "g", "b"]
    for idx, name in enumerate(channel_names):
        channel = arr[:, :, idx]
        features[f"{name}_mean"] = float(channel.mean())
        features[f"{name}_std"] = float(channel.std())
        features[f"{name}_min"] = float(channel.min())
        features[f"{name}_max"] = float(channel.max())
    return features


def compute_apparel_wear_metrics(ref_bytes: bytes, ret_bytes: bytes) -> Dict[str, float]:
    """
    Detect signs of one-night / festival wear ('wardrobing') between a clean
    warehouse dress image and a returned garment image:
      - hemlineContamination: luminance darkening & colour shift in bottom 25% hemline
      - creaseAnomaly: edge-density distortion from wearing / creasing / ironing
      - wearScore: weighted [0, 1] wear probability (higher = more likely worn)
    """
    ref_img = _load_and_resize(ref_bytes)
    ret_img = _load_and_resize(ret_bytes)

    ref_arr = np.asarray(ref_img, dtype=np.float64)
    ret_arr = np.asarray(ret_img, dtype=np.float64)

    # Bottom 25% hemline strip comparison (mud, dust, sweat, stain darkening)
    hem_start = int(_TARGET_SIZE[1] * 0.75)
    ref_hem = ref_arr[hem_start:, :, :]
    ret_hem = ret_arr[hem_start:, :, :]

    hem_rgb_delta = float(np.mean(np.abs(ref_hem.mean(axis=(0, 1)) - ret_hem.mean(axis=(0, 1)))) / 255.0)
    ref_hem_hist = _rgb_histogram(Image.fromarray(ref_hem.astype(np.uint8)))
    ret_hem_hist = _rgb_histogram(Image.fromarray(ret_hem.astype(np.uint8)))
    hem_hist_sim = _normalised_cross_correlation(ref_hem_hist, ret_hem_hist)
    hemline_contamination = float(np.clip(0.6 * (1.0 - hem_hist_sim) + 0.4 * min(hem_rgb_delta * 2.5, 1.0), 0.0, 1.0))

    # Full-garment crease / wrinkle density shift via edge map
    e_ref = _edge_map(ref_img)
    e_ret = _edge_map(ret_img)
    edge_density_delta = abs(float(e_ref.mean()) - float(e_ret.mean()))
    edge_sim = _normalised_cross_correlation(e_ref.flatten(), e_ret.flatten())
    crease_anomaly = float(np.clip(0.65 * (1.0 - edge_sim) + 0.35 * min(edge_density_delta * 4.0, 1.0), 0.0, 1.0))

    wear_score = float(np.clip(0.55 * hemline_contamination + 0.45 * crease_anomaly, 0.0, 1.0))

    return {
        "hemlineContamination": round(hemline_contamination, 4),
        "creaseAnomaly": round(crease_anomaly, 4),
        "wearScore": round(wear_score, 4),
    }


def compute_universal_spatial_metrics(ref_bytes: bytes, ret_bytes: bytes, grid: int = 4) -> Dict[str, float]:
    """
    Universal 4x4 (16-zone) spatial patch comparison for ANY object category
    (electronics, cosmetics, appliances, luxury accessories, apparel, custom goods).
    Detects localized scratches, broken seals, missing accessories, or stains
    even when overall global colour stays similar.
    """
    ref_img = _load_and_resize(ref_bytes)
    ret_img = _load_and_resize(ret_bytes)

    ref_arr = np.asarray(ref_img, dtype=np.float64)
    ret_arr = np.asarray(ret_img, dtype=np.float64)
    ref_edge = _edge_map(ref_img)
    ret_edge = _edge_map(ret_img)

    h, w = _TARGET_SIZE[1], _TARGET_SIZE[0]
    ph, pw = h // grid, w // grid

    zone_scores = []
    for r in range(grid):
        for c in range(grid):
            y0, y1 = r * ph, (r + 1) * ph
            x0, x1 = c * pw, (c + 1) * pw
            p_ref = ref_arr[y0:y1, x0:x1, :]
            p_ret = ret_arr[y0:y1, x0:x1, :]
            rgb_shift = float(np.mean(np.abs(p_ref.mean(axis=(0, 1)) - p_ret.mean(axis=(0, 1)))) / 255.0)
            e_ref = ref_edge[y0:y1, x0:x1]
            e_ret = ret_edge[y0:y1, x0:x1]
            edge_shift = abs(float(e_ref.mean()) - float(e_ret.mean()))
            patch_anomaly = float(np.clip(0.65 * min(rgb_shift * 2.5, 1.0) + 0.35 * min(edge_shift * 4.0, 1.0), 0.0, 1.0))
            zone_scores.append(patch_anomaly)

    max_zone_shift = max(zone_scores) if zone_scores else 0.0
    avg_zone_shift = sum(zone_scores) / len(zone_scores) if zone_scores else 0.0
    surface_anomaly = float(np.clip(0.55 * max_zone_shift + 0.45 * avg_zone_shift, 0.0, 1.0))

    return {
        "maxZoneShift": round(max_zone_shift, 4),
        "avgZoneShift": round(avg_zone_shift, 4),
        "surfaceAnomalyScore": round(surface_anomaly, 4),
    }
