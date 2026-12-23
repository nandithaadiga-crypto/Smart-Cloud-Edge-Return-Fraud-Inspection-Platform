"""
Vision analysis router.

Endpoints:
  POST /api/v1/vision/analyze        — real image upload + analysis
  POST /api/v1/vision/analyze-demo   — JSON-only demo mode
  GET  /api/v1/vision/history        — last 10 results from Redis
"""
from __future__ import annotations

import random
import time
import uuid
from typing import Any, Dict, List

import structlog
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import JSONResponse

from models.schemas import (
    AnalysisResponse,
    ApparelAnalysisResponse,
    ConfidenceLevel,
    DemoAnalysisRequest,
    DemoScenario,
    HistoryResponse,
    UniversalAnalysisResponse,
    Verdict,
)
from services.image_processor import (
    compute_apparel_wear_metrics,
    compute_histogram_similarity,
    compute_structural_score,
    compute_universal_spatial_metrics,
)

logger = structlog.get_logger(__name__)

router = APIRouter(prefix="/api/v1/vision", tags=["vision"])


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _derive_confidence(similarity: float) -> ConfidenceLevel:
    if similarity > 0.85 or similarity < 0.25:
        return ConfidenceLevel.HIGH
    if similarity > 0.65 or similarity < 0.40:
        return ConfidenceLevel.MEDIUM
    return ConfidenceLevel.LOW


def _derive_verdict(similarity: float) -> Verdict:
    if similarity > 0.75:
        return Verdict.GENUINE
    if similarity < 0.45:
        return Verdict.SUSPECTED_FRAUD
    return Verdict.INCONCLUSIVE


def _fraud_probability(similarity: float) -> float:
    """Invert similarity with a slight S-curve to get fraud probability."""
    raw = 1.0 - similarity
    # Sharpen extremes slightly
    sharpened = raw ** 0.8
    return round(min(max(sharpened, 0.0), 1.0), 4)


def _build_recommendations(verdict: Verdict, similarity: float) -> List[str]:
    if verdict == Verdict.GENUINE:
        return ["Item verified as genuine — approve return", "No further inspection required"]
    if verdict == Verdict.SUSPECTED_FRAUD:
        return [
            "Flag for manual review by senior agent",
            "Cross-reference with original purchase images",
            "Consider rejecting return pending investigation",
            f"Visual similarity critically low ({similarity:.2%})",
        ]
    return [
        "Borderline case — recommend secondary physical inspection",
        "Request additional photos from customer",
        f"Similarity score ({similarity:.2%}) is inconclusive",
    ]


async def _persist_result(request: Request, payload: Dict[str, Any]) -> None:
    """Best-effort persist and publish; never raises to the caller."""
    redis_svc = getattr(request.app.state, "redis", None)
    if redis_svc is None:
        logger.warning("redis.unavailable", context="persist_result")
        return
    try:
        await redis_svc.store_analysis_result(payload["analysisId"], payload)
        await redis_svc.publish_vision_event(payload)
    except Exception as exc:
        logger.error("redis.persist_failed", error=str(exc))


# ---------------------------------------------------------------------------
# POST /api/v1/vision/analyze
# ---------------------------------------------------------------------------
@router.post(
    "/analyze",
    response_model=AnalysisResponse,
    summary="Analyse real warehouse vs returned images",
)
async def analyze_images(
    request: Request,
    orderId: str = Form(...),
    productId: str = Form(...),
    agentId: str = Form(...),
    warehouseImage: UploadFile = File(..., description="Original warehouse photo"),
    returnedImage: UploadFile = File(..., description="Returned item photo"),
) -> AnalysisResponse:
    """
    Accept two images (warehouse reference + returned item), run colour
    histogram and structural edge-map comparison, and return a fraud verdict.
    """
    start_ns = time.perf_counter_ns()
    analysis_id = str(uuid.uuid4())

    # --- validate MIME types ---------------------------------------------------
    allowed_types = {"image/jpeg", "image/png", "image/webp", "image/gif"}
    for uf in (warehouseImage, returnedImage):
        if uf.content_type and uf.content_type not in allowed_types:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Unsupported image type: {uf.content_type}",
            )

    # --- read file bytes -------------------------------------------------------
    try:
        warehouse_bytes = await warehouseImage.read()
        returned_bytes = await returnedImage.read()
    except Exception as exc:
        logger.error("image.read_failed", error=str(exc))
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to read uploaded images",
        ) from exc

    if not warehouse_bytes or not returned_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or both uploaded images are empty",
        )

    # --- compute scores --------------------------------------------------------
    try:
        color_histogram_score = compute_histogram_similarity(warehouse_bytes, returned_bytes)
        structural_score = compute_structural_score(warehouse_bytes, returned_bytes)
    except Exception as exc:
        logger.error("image.processing_failed", error=str(exc))
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Image processing failed: {exc}",
        ) from exc

    # Combined score: histogram 60 % + structural 40 %
    similarity_score = round(color_histogram_score * 0.6 + structural_score * 0.4, 4)
    color_histogram_score = round(color_histogram_score, 4)
    structural_score = round(structural_score, 4)

    verdict = _derive_verdict(similarity_score)
    confidence = _derive_confidence(similarity_score)
    fraud_prob = _fraud_probability(similarity_score)
    recommendations = _build_recommendations(verdict, similarity_score)

    elapsed_ms = (time.perf_counter_ns() - start_ns) / 1_000_000

    response = AnalysisResponse(
        analysisId=analysis_id,
        orderId=orderId,
        productId=productId,
        similarityScore=similarity_score,
        confidenceLevel=confidence,
        fraudProbability=fraud_prob,
        colorHistogramScore=color_histogram_score,
        structuralScore=structural_score,
        verdict=verdict,
        processingTimeMs=round(elapsed_ms, 2),
        recommendations=recommendations,
    )

    logger.info(
        "vision.analyze.complete",
        analysis_id=analysis_id,
        order_id=orderId,
        verdict=verdict.value,
        similarity=similarity_score,
        processing_ms=round(elapsed_ms, 2),
    )

    # Persist asynchronously (best-effort)
    await _persist_result(request, response.model_dump())

    return response


# ---------------------------------------------------------------------------
# POST /api/v1/vision/analyze-demo
# ---------------------------------------------------------------------------
@router.post(
    "/analyze-demo",
    response_model=AnalysisResponse,
    summary="Demo mode — JSON only, no image upload required",
)
async def analyze_demo(
    request: Request,
    body: DemoAnalysisRequest,
) -> AnalysisResponse:
    """
    Return realistic mock scores based on the requested scenario.
    Intended for frontend demo/testing without requiring real images.
    """
    start_ns = time.perf_counter_ns()
    analysis_id = str(uuid.uuid4())

    # --- Scenario-based score ranges ------------------------------------------
    scenario_ranges: Dict[DemoScenario, Dict[str, tuple]] = {
        DemoScenario.GENUINE: {
            "hist": (0.80, 0.95),
            "struct": (0.78, 0.92),
        },
        DemoScenario.FRAUD: {
            "hist": (0.10, 0.30),
            "struct": (0.12, 0.35),
        },
        DemoScenario.INCONCLUSIVE: {
            "hist": (0.42, 0.62),
            "struct": (0.40, 0.65),
        },
    }

    ranges = scenario_ranges[body.scenario]

    def _rand(lo: float, hi: float) -> float:
        return round(random.uniform(lo, hi), 4)

    color_histogram_score = _rand(*ranges["hist"])
    structural_score = _rand(*ranges["struct"])
    similarity_score = round(color_histogram_score * 0.6 + structural_score * 0.4, 4)

    verdict = _derive_verdict(similarity_score)
    confidence = _derive_confidence(similarity_score)
    fraud_prob = _fraud_probability(similarity_score)
    recommendations = _build_recommendations(verdict, similarity_score)

    elapsed_ms = (time.perf_counter_ns() - start_ns) / 1_000_000

    response = AnalysisResponse(
        analysisId=analysis_id,
        orderId=body.orderId,
        productId=body.productId,
        similarityScore=similarity_score,
        confidenceLevel=confidence,
        fraudProbability=fraud_prob,
        colorHistogramScore=color_histogram_score,
        structuralScore=structural_score,
        verdict=verdict,
        processingTimeMs=round(elapsed_ms, 2),
        recommendations=recommendations,
    )

    logger.info(
        "vision.analyze_demo.complete",
        analysis_id=analysis_id,
        scenario=body.scenario.value,
        verdict=verdict.value,
        similarity=similarity_score,
    )

    await _persist_result(request, response.model_dump())

    return response


# ---------------------------------------------------------------------------
# GET /api/v1/vision/history
# ---------------------------------------------------------------------------
@router.get(
    "/history",
    response_model=HistoryResponse,
    summary="Return last 10 analysis results",
)
async def get_history(request: Request) -> HistoryResponse:
    """Retrieve the 10 most recent analysis results stored in Redis."""
    redis_svc = getattr(request.app.state, "redis", None)
    if redis_svc is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Redis is not available",
        )
    try:
        raw_results = await redis_svc.get_recent_results(limit=10)
    except Exception as exc:
        logger.error("redis.history_failed", error=str(exc))
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to retrieve history from Redis",
        ) from exc

    parsed: List[AnalysisResponse] = []
    for item in raw_results:
        try:
            parsed.append(AnalysisResponse(**item))
        except Exception as exc:
            logger.warning("history.parse_error", error=str(exc))

    return HistoryResponse(results=parsed, total=len(parsed))


# ---------------------------------------------------------------------------
# POST /api/v1/vision/analyze-apparel
# ---------------------------------------------------------------------------
@router.post(
    "/analyze-apparel",
    response_model=ApparelAnalysisResponse,
    summary="Detect festival wear / wardrobing on returned garments",
)
async def analyze_apparel(
    request: Request,
    orderId: str = Form(...),
    productId: str = Form(...),
    agentId: str = Form(...),
    warehouseImage: UploadFile = File(..., description="Clean warehouse garment photo"),
    returnedImage: UploadFile = File(..., description="Returned doorstep garment photo"),
) -> ApparelAnalysisResponse:
    """
    Compare warehouse garment photo vs returned garment photo for both overall
    visual similarity AND wear indicators (hemline stains/dust & crease anomaly).
    """
    start_ns = time.perf_counter_ns()
    analysis_id = str(uuid.uuid4())

    warehouse_bytes = await warehouseImage.read()
    returned_bytes = await returnedImage.read()
    if not warehouse_bytes or not returned_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both warehouse and returned garment images are required",
        )

    try:
        color_hist = compute_histogram_similarity(warehouse_bytes, returned_bytes)
        structural = compute_structural_score(warehouse_bytes, returned_bytes)
        wear = compute_apparel_wear_metrics(warehouse_bytes, returned_bytes)
    except Exception as exc:
        logger.error("apparel.processing_failed", error=str(exc))
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Apparel image processing failed: {exc}",
        ) from exc

    similarity_score = round(color_hist * 0.6 + structural * 0.4, 4)
    wear_score = wear["wearScore"]
    wardrobing_detected = wear_score >= 0.42 or similarity_score < 0.55

    # Penalize similarity by wear severity for apparel returns
    effective_score = max(0.0, round(similarity_score * (1.0 - 0.55 * wear_score), 4))
    verdict = Verdict.SUSPECTED_FRAUD if wardrobing_detected else _derive_verdict(effective_score)
    confidence = _derive_confidence(effective_score)
    fraud_prob = round(min(1.0, max(_fraud_probability(effective_score), wear_score)), 4)

    recommendations = (
        [
            "Wardrobing wear detected — reject refund or apply cleaning/damage deduction",
            f"Hemline stain/dust delta: {wear['hemlineContamination']:.0%}, Crease distortion: {wear['creaseAnomaly']:.0%}",
            "Inspect 360° external tamper seal & fragrance/sweat odor at doorstep",
        ]
        if wardrobing_detected
        else ["No visual wear or hemline contamination detected", "Verify 360° tag seal before approving refund"]
    )

    elapsed_ms = (time.perf_counter_ns() - start_ns) / 1_000_000

    response = ApparelAnalysisResponse(
        analysisId=analysis_id,
        orderId=orderId,
        productId=productId,
        similarityScore=similarity_score,
        confidenceLevel=confidence,
        fraudProbability=fraud_prob,
        colorHistogramScore=round(color_hist, 4),
        structuralScore=round(structural, 4),
        verdict=verdict,
        processingTimeMs=round(elapsed_ms, 2),
        recommendations=recommendations,
        hemlineContamination=wear["hemlineContamination"],
        creaseAnomaly=wear["creaseAnomaly"],
        wearScore=wear_score,
        wardrobingDetected=wardrobing_detected,
    )

    await _persist_result(request, response.model_dump())
    return response


# ---------------------------------------------------------------------------
# POST /api/v1/vision/analyze-universal
# ---------------------------------------------------------------------------
@router.post(
    "/analyze-universal",
    response_model=UniversalAnalysisResponse,
    summary="Universal 16-zone object visual inspection for any product category",
)
async def analyze_universal(
    request: Request,
    orderId: str = Form(...),
    productId: str = Form("CUSTOM"),
    category: str = Form("general"),
    agentId: str = Form(...),
    warehouseImage: UploadFile = File(..., description="Warehouse reference photo of object"),
    returnedImage: UploadFile = File(..., description="Returned doorstep photo of object"),
) -> UniversalAnalysisResponse:
    """
    Universal multi-category CV inspection combining global RGB histogram,
    edge structure, and 4x4 (16-zone) localized surface anomaly detection.
    """
    start_ns = time.perf_counter_ns()
    analysis_id = str(uuid.uuid4())

    warehouse_bytes = await warehouseImage.read()
    returned_bytes = await returnedImage.read()
    if not warehouse_bytes or not returned_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both warehouse and returned object images are required",
        )

    try:
        color_hist = compute_histogram_similarity(warehouse_bytes, returned_bytes)
        structural = compute_structural_score(warehouse_bytes, returned_bytes)
        spatial = compute_universal_spatial_metrics(warehouse_bytes, returned_bytes)
    except Exception as exc:
        logger.error("universal.processing_failed", error=str(exc))
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Universal image processing failed: {exc}",
        ) from exc

    similarity_score = round(color_hist * 0.6 + structural * 0.4, 4)
    surface_anomaly = spatial["surfaceAnomalyScore"]
    anomaly_detected = surface_anomaly >= 0.40 or similarity_score < 0.55

    effective_score = max(0.0, round(similarity_score * (1.0 - 0.5 * surface_anomaly), 4))
    verdict = Verdict.SUSPECTED_FRAUD if anomaly_detected else _derive_verdict(effective_score)
    confidence = _derive_confidence(effective_score)
    fraud_prob = round(min(1.0, max(_fraud_probability(effective_score), surface_anomaly)), 4)

    recommendations = (
        [
            f"Localized tampering/surface change detected across {category} item",
            f"Worst-zone shift: {spatial['maxZoneShift']:.0%}, Overall surface anomaly: {surface_anomaly:.0%}",
            "Verify physical seal, weight tolerance, and accessories before refund",
        ]
        if anomaly_detected
        else [f"Object visual verification passed ({category})", "Proceed with policy check"]
    )

    elapsed_ms = (time.perf_counter_ns() - start_ns) / 1_000_000

    response = UniversalAnalysisResponse(
        analysisId=analysis_id,
        orderId=orderId,
        productId=productId,
        category=category,
        similarityScore=similarity_score,
        confidenceLevel=confidence,
        fraudProbability=fraud_prob,
        colorHistogramScore=round(color_hist, 4),
        structuralScore=round(structural, 4),
        verdict=verdict,
        processingTimeMs=round(elapsed_ms, 2),
        recommendations=recommendations,
        maxZoneShift=spatial["maxZoneShift"],
        surfaceAnomalyScore=surface_anomaly,
        anomalyDetected=anomaly_detected,
    )

    await _persist_result(request, response.model_dump())
    return response
