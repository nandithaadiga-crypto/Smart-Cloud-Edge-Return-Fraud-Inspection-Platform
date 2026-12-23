# =============================================================================
# ReturnGuard — Distributed Anti-Fraud & Return Inspection Platform
# Makefile — Developer shortcuts for Docker Compose and Kubernetes workflows
# =============================================================================

.PHONY: help up down restart logs build clean \
        k8s-deploy k8s-delete k8s-status k8s-logs k8s-pods k8s-hpa k8s-describe \
        test-gateway test-verify test-vision test-audit \
        demo-login demo-inspect demo-vision \
        lint format

# Default namespace for Kubernetes commands
K8S_NS    := returnguard
GATEWAY   := http://localhost:3000
VERIFY    := http://localhost:3001
VISION    := http://localhost:8000
AUDIT     := http://localhost:3002

# ANSI colour helpers (works on macOS/Linux; Windows: use Git Bash or WSL)
BOLD      := \033[1m
RESET     := \033[0m
GREEN     := \033[0;32m
CYAN      := \033[0;36m
YELLOW    := \033[0;33m
RED       := \033[0;31m

# =============================================================================
# HELP
# =============================================================================

help: ## Show this help message
	@echo ""
	@echo "$(BOLD)ReturnGuard — Developer Command Reference$(RESET)"
	@echo "$(CYAN)==========================================$(RESET)"
	@echo ""
	@echo "$(BOLD)Docker Compose:$(RESET)"
	@grep -E '^(up|down|restart|logs|build|clean):.*##' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*##"}; {printf "  $(GREEN)%-20s$(RESET) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(BOLD)Kubernetes:$(RESET)"
	@grep -E '^k8s-[a-z-]+:.*##' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*##"}; {printf "  $(GREEN)%-20s$(RESET) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(BOLD)Health Checks:$(RESET)"
	@grep -E '^test-[a-z-]+:.*##' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*##"}; {printf "  $(GREEN)%-20s$(RESET) %s\n", $$1, $$2}'
	@echo ""
	@echo "$(BOLD)Demo Requests:$(RESET)"
	@grep -E '^demo-[a-z-]+:.*##' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*##"}; {printf "  $(GREEN)%-20s$(RESET) %s\n", $$1, $$2}'
	@echo ""

# =============================================================================
# DOCKER COMPOSE — LOCAL DEVELOPMENT
# =============================================================================

up: ## Build and start all services (docker-compose up --build)
	@echo "$(CYAN)► Starting ReturnGuard stack...$(RESET)"
	docker-compose up --build

up-detached: ## Start all services in background
	@echo "$(CYAN)► Starting ReturnGuard stack (detached)...$(RESET)"
	docker-compose up --build -d
	@echo "$(GREEN)✓ Stack running. Dashboard: http://localhost:3003$(RESET)"
	@echo "  Gateway:  http://localhost:3000"
	@echo "  Vision:   http://localhost:8000/docs"
	@echo "  Audit:    http://localhost:3002"

down: ## Stop and remove all containers (docker-compose down)
	@echo "$(YELLOW)► Stopping ReturnGuard stack...$(RESET)"
	docker-compose down

down-volumes: ## Stop containers AND remove volumes (clears database!)
	@echo "$(RED)► Stopping stack and removing ALL volumes (data will be lost)...$(RESET)"
	docker-compose down -v

restart: down up ## Full restart — stop, rebuild, and start

build: ## Build all Docker images without starting
	@echo "$(CYAN)► Building all service images...$(RESET)"
	docker-compose build

logs: ## Stream logs from all services
	docker-compose logs -f

logs-gateway: ## Stream gateway logs only
	docker-compose logs -f gateway

logs-verify: ## Stream verification-service logs only
	docker-compose logs -f verification-service

logs-vision: ## Stream vision-service logs only
	docker-compose logs -f vision-service

logs-audit: ## Stream audit-service logs only
	docker-compose logs -f audit-service

logs-frontend: ## Stream frontend logs only
	docker-compose logs -f frontend

clean: ## Remove containers, images, and volumes
	@echo "$(RED)► Cleaning all ReturnGuard Docker resources...$(RESET)"
	docker-compose down --rmi local -v --remove-orphans
	@echo "$(GREEN)✓ Clean complete.$(RESET)"

ps: ## Show running container status
	docker-compose ps

# =============================================================================
# KUBERNETES — CLUSTER OPERATIONS
# =============================================================================

k8s-deploy: ## Apply all Kubernetes manifests (kubectl apply -f k8s/)
	@echo "$(CYAN)► Deploying ReturnGuard to Kubernetes namespace: $(K8S_NS)$(RESET)"
	kubectl apply -f k8s/namespace.yaml
	kubectl apply -f k8s/configmap.yaml
	kubectl apply -f k8s/secrets.yaml
	kubectl apply -f k8s/pvc.yaml
	kubectl apply -f k8s/
	@echo "$(GREEN)✓ Manifests applied. Run 'make k8s-pods' to monitor startup.$(RESET)"

k8s-delete: ## Delete all Kubernetes resources in the namespace
	@echo "$(RED)► Deleting all ReturnGuard Kubernetes resources...$(RESET)"
	kubectl delete -f k8s/ --ignore-not-found
	kubectl delete namespace $(K8S_NS) --ignore-not-found
	@echo "$(GREEN)✓ Namespace and resources deleted.$(RESET)"

k8s-status: ## Show all resources in the returnguard namespace
	@echo "$(CYAN)── Kubernetes Resources: $(K8S_NS) ──$(RESET)"
	kubectl get all -n $(K8S_NS)

k8s-pods: ## Watch pod startup in the returnguard namespace
	kubectl get pods -n $(K8S_NS) -w

k8s-hpa: ## Watch HPA scaling events (vision-service)
	@echo "$(CYAN)► Watching HPA for vision-service (Ctrl+C to stop)...$(RESET)"
	kubectl get hpa -n $(K8S_NS) -w

k8s-hpa-describe: ## Describe HPA in detail (scaling conditions, events)
	kubectl describe hpa vision-service-hpa -n $(K8S_NS)

k8s-logs: ## Stream vision-service logs across all replicas
	kubectl logs -n $(K8S_NS) -l app=vision-service -f

k8s-logs-gateway: ## Stream gateway logs from Kubernetes
	kubectl logs -n $(K8S_NS) -l app=gateway -f

k8s-logs-audit: ## Stream audit-service logs from Kubernetes
	kubectl logs -n $(K8S_NS) -l app=audit-service -f

k8s-describe: ## Describe all pods in the namespace (debug crashes)
	kubectl describe pods -n $(K8S_NS)

k8s-top: ## Show CPU/memory usage per pod
	kubectl top pods -n $(K8S_NS)

k8s-network: ## Show NetworkPolicy rules
	kubectl get networkpolicy -n $(K8S_NS)

k8s-port-gateway: ## Port-forward gateway to localhost:3000 (bypass ingress)
	kubectl port-forward -n $(K8S_NS) svc/gateway-service 3000:3000

k8s-port-vision: ## Port-forward vision service to localhost:8000
	kubectl port-forward -n $(K8S_NS) svc/vision-service 8000:8000

k8s-rollout-vision: ## Restart vision-service pods (rolling restart)
	kubectl rollout restart deployment/vision-service -n $(K8S_NS)
	kubectl rollout status deployment/vision-service -n $(K8S_NS)

minikube-setup: ## Start Minikube with recommended resources and enable ingress
	@echo "$(CYAN)► Starting Minikube (4 CPUs, 8GB RAM)...$(RESET)"
	minikube start --cpus=4 --memory=8192 --driver=docker
	minikube addons enable ingress
	@echo "$(GREEN)✓ Minikube ready. Run 'eval \$$(minikube docker-env)' then 'make build'$(RESET)"

minikube-load: ## Tag and load all images into Minikube's Docker daemon
	@echo "$(CYAN)► Tagging and loading images into Minikube...$(RESET)"
	docker tag returnguard-gateway              returnguard/gateway:latest
	docker tag returnguard-verification-service returnguard/verification:latest
	docker tag returnguard-vision-service       returnguard/vision:latest
	docker tag returnguard-audit-service        returnguard/audit:latest
	docker tag returnguard-frontend             returnguard/frontend:latest
	@echo "$(GREEN)✓ Images tagged. Run 'make k8s-deploy' to deploy.$(RESET)"

# =============================================================================
# HEALTH CHECKS — SERVICE CONNECTIVITY
# =============================================================================

test-gateway: ## Curl the gateway health endpoint
	@echo "$(CYAN)► Testing Gateway health ($(GATEWAY)/health)...$(RESET)"
	@curl -s -o /dev/null -w "HTTP %{http_code} — %{time_total}s\n" $(GATEWAY)/health || \
		echo "$(RED)✗ Gateway unreachable. Is the stack running?$(RESET)"
	@curl -s $(GATEWAY)/health | python3 -m json.tool 2>/dev/null || true

test-verify: ## Curl the verification service health endpoint
	@echo "$(CYAN)► Testing Verification Service health ($(VERIFY)/health)...$(RESET)"
	@curl -s -o /dev/null -w "HTTP %{http_code} — %{time_total}s\n" $(VERIFY)/health || \
		echo "$(RED)✗ Verification service unreachable.$(RESET)"

test-vision: ## Curl the vision service health endpoint
	@echo "$(CYAN)► Testing Vision Service health ($(VISION)/health)...$(RESET)"
	@curl -s -o /dev/null -w "HTTP %{http_code} — %{time_total}s\n" $(VISION)/health || \
		echo "$(RED)✗ Vision service unreachable.$(RESET)"

test-audit: ## Curl the audit service health endpoint
	@echo "$(CYAN)► Testing Audit Service health ($(AUDIT)/health)...$(RESET)"
	@curl -s -o /dev/null -w "HTTP %{http_code} — %{time_total}s\n" $(AUDIT)/health || \
		echo "$(RED)✗ Audit service unreachable.$(RESET)"

test-all: test-gateway test-verify test-vision test-audit ## Health check ALL services
	@echo "$(GREEN)✓ All health checks completed.$(RESET)"

# =============================================================================
# DEMO REQUESTS — END-TO-END API WALKTHROUGH
# =============================================================================

demo-login: ## Login as agent001 and display the JWT token
	@echo "$(CYAN)► Logging in as agent001...$(RESET)"
	@curl -s -X POST $(GATEWAY)/api/v1/auth/login \
		-H "Content-Type: application/json" \
		-d '{"username":"agent001","password":"returnguard123"}' \
		| python3 -m json.tool
	@echo ""
	@echo "$(YELLOW)Tip: export TOKEN=<token_value> to use in demo-inspect$(RESET)"

demo-inspect: ## Run a sample inspection (requires TOKEN env var from demo-login)
	@echo "$(CYAN)► Running demo inspection for PROD-001...$(RESET)"
	@if [ -z "$$TOKEN" ]; then \
		echo "$(RED)✗ TOKEN is not set. Run 'make demo-login' first and export the token.$(RESET)"; \
		exit 1; \
	fi
	curl -s -X POST $(GATEWAY)/api/v1/verify/inspect \
		-H "Authorization: Bearer $$TOKEN" \
		-H "Content-Type: application/json" \
		-d '{"productId":"PROD-001","serialNumber":"SN-IPHONE15-BLACK-001","measuredWeight":171}' \
		| python3 -m json.tool

demo-vision: ## Run a demo vision analysis (no image upload required)
	@echo "$(CYAN)► Running demo vision analysis...$(RESET)"
	@if [ -z "$$TOKEN" ]; then \
		echo "$(RED)✗ TOKEN is not set. Run 'make demo-login' first and export the token.$(RESET)"; \
		exit 1; \
	fi
	curl -s -X POST $(GATEWAY)/api/v1/vision/analyze-demo \
		-H "Authorization: Bearer $$TOKEN" \
		-H "Content-Type: application/json" \
		-d '{"productId":"PROD-001","scenario":"normal"}' \
		| python3 -m json.tool

demo-audit-logs: ## Fetch paginated audit logs
	@echo "$(CYAN)► Fetching audit logs...$(RESET)"
	@if [ -z "$$TOKEN" ]; then \
		echo "$(RED)✗ TOKEN is not set. Run 'make demo-login' first and export the token.$(RESET)"; \
		exit 1; \
	fi
	curl -s "$(GATEWAY)/api/v1/audit/logs?page=1&limit=5" \
		-H "Authorization: Bearer $$TOKEN" \
		| python3 -m json.tool

demo-audit-stats: ## Fetch aggregate fraud statistics
	@echo "$(CYAN)► Fetching audit statistics...$(RESET)"
	@if [ -z "$$TOKEN" ]; then \
		echo "$(RED)✗ TOKEN is not set. Run 'make demo-login' first and export the token.$(RESET)"; \
		exit 1; \
	fi
	curl -s $(GATEWAY)/api/v1/audit/stats \
		-H "Authorization: Bearer $$TOKEN" \
		| python3 -m json.tool

demo-product: ## Get product baseline for PROD-001
	@echo "$(CYAN)► Fetching product baseline for PROD-001...$(RESET)"
	@if [ -z "$$TOKEN" ]; then \
		echo "$(RED)✗ TOKEN is not set. Run 'make demo-login' first and export the token.$(RESET)"; \
		exit 1; \
	fi
	curl -s $(GATEWAY)/api/v1/verify/product/PROD-001 \
		-H "Authorization: Bearer $$TOKEN" \
		| python3 -m json.tool

demo-me: ## Show authenticated agent profile
	@echo "$(CYAN)► Fetching agent profile...$(RESET)"
	@if [ -z "$$TOKEN" ]; then \
		echo "$(RED)✗ TOKEN is not set. Run 'make demo-login' first and export the token.$(RESET)"; \
		exit 1; \
	fi
	curl -s $(GATEWAY)/api/v1/auth/me \
		-H "Authorization: Bearer $$TOKEN" \
		| python3 -m json.tool
