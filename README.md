# 📊 Grafana Observability Stack

A comprehensive monitoring and observability demo using **Grafana**, **Prometheus**, **Loki**, and **Tempo** to monitor a Node.js application consuming the Alpha Vantage financial API.

![Grafana Dashboard](https://img.shields.io/badge/Grafana-F46800?style=for-the-badge&logo=grafana&logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus-E6522C?style=for-the-badge&logo=prometheus&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      Grafana Dashboard                          │
│                      (Port 3001)                                │
└───────────────┬─────────────────┬─────────────────┬─────────────┘
                │                 │                 │
        ┌───────▼───────┐ ┌───────▼───────┐ ┌───────▼───────┐
        │  Prometheus   │ │     Loki      │ │    Tempo      │
        │   (Metrics)   │ │    (Logs)     │ │   (Traces)    │
        │   Port 9090   │ │  Port 3100    │ │  Port 3200    │
        └───────┬───────┘ └───────┬───────┘ └───────┬───────┘
                │                 │                 │
                └─────────────────┼─────────────────┘
                                  │
                        ┌─────────▼─────────┐
                        │   Node.js App     │
                        │   (Port 3000)     │
                        │                   │
                        │  - Express API    │
                        │  - Alpha Vantage  │
                        │  - /metrics       │
                        └───────────────────┘
```

## 🚀 Quick Start

### Prerequisites

- Docker & Docker Compose
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/Grafana-Learning.git
cd Grafana-Learning
```

### 2. Configure Environment

```bash
# Copy the example environment file
cp .env.example .env

# Edit .env and add your Alpha Vantage API key
# Get a free key at: https://www.alphavantage.co/support/#api-key
```

### 3. Start the Stack

```bash
# Build and start all services
docker-compose up -d

# View logs (optional)
docker-compose logs -f
```

### 4. Access Services

| Service | URL | Credentials |
|---------|-----|-------------|
| **Grafana** | http://localhost:3001 | admin / admin |
| **Application** | http://localhost:3000 | - |
| **Prometheus** | http://localhost:9090 | - |
| **Loki** | http://localhost:3100 | - |
| **Tempo** | http://localhost:3200 | - |

## 📡 API Endpoints

### Health Check
```bash
curl http://localhost:3000/api/health
```

### Get Stock Quote
```bash
curl http://localhost:3000/api/stock/AAPL
```

### Get Intraday Data
```bash
curl http://localhost:3000/api/stock/AAPL/intraday?interval=5min
```

### Search Symbols
```bash
curl "http://localhost:3000/api/search?keywords=apple"
```

### Prometheus Metrics
```bash
curl http://localhost:3000/metrics
```

### Demo Endpoints (for testing)
```bash
# Slow response (2 seconds)
curl http://localhost:3000/api/demo/slow

# Simulated error
curl http://localhost:3000/api/demo/error

# Random latency (100-500ms)
curl http://localhost:3000/api/demo/random
```

## 📊 Dashboard Features

The pre-configured Grafana dashboard includes:

### System Overview
- 🖥️ **CPU Usage** - Gauge showing Node.js process CPU utilization
- 💾 **Memory Usage** - Heap memory consumption in MB
- 📈 **Request Rate** - Requests per minute by endpoint

### HTTP Metrics
- ⏱️ **Latency Percentiles** - P50, P95, P99 response times
- 📊 **Status Codes** - Distribution of 2xx, 4xx, 5xx responses
- 📉 **Error Rate** - Application error tracking

### Logs Panel
- 📝 Real-time log streaming from the application
- 🔍 Filter and search capabilities
- 🔗 Correlation with traces

### Traces Panel
- 🔍 Distributed trace visualization
- 📊 Service dependency graphs
- ⏱️ Span timing analysis

## 🛠️ Tech Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Application | Node.js + Express | REST API server |
| Metrics | Prometheus + prom-client | Metrics collection |
| Logging | Loki + Winston | Log aggregation |
| Tracing | Tempo + OpenTelemetry | Distributed tracing |
| Dashboard | Grafana | Visualization |
| Container | Docker Compose | Orchestration |

## 📁 Project Structure

```
.
├── config/
│   ├── prometheus.yml      # Prometheus scrape configuration
│   ├── loki-config.yml     # Loki ingestion settings
│   └── tempo-config.yml    # Tempo trace collection
├── grafana/
│   ├── dashboards/
│   │   └── observability.json  # Pre-built dashboard
│   └── provisioning/
│       ├── dashboards/
│       │   └── dashboards.yml
│       └── datasources/
│           └── datasources.yml
├── src/
│   ├── index.js            # Main application entry
│   ├── logger.js           # Winston logger config
│   ├── metrics.js          # Prometheus metrics
│   └── tracing.js          # OpenTelemetry setup
├── .env.example            # Environment template
├── .gitignore
├── docker-compose.yml      # Service orchestration
├── Dockerfile              # App container build
├── package.json
└── README.md
```

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `ALPHA_VANTAGE_API_KEY` | Alpha Vantage API key | Required |
| `PORT` | Application port | 3000 |
| `NODE_ENV` | Node environment | development |
| `LOKI_URL` | Loki endpoint | http://loki:3100 |
| `TEMPO_URL` | Tempo OTLP endpoint | http://tempo:4317 |

### Prometheus Metrics

The application exposes the following custom metrics:

| Metric | Type | Description |
|--------|------|-------------|
| `http_request_duration_seconds` | Histogram | Request latency |
| `http_requests_total` | Counter | Total requests |
| `http_requests_in_progress` | Gauge | Active requests |
| `alphavantage_api_calls_total` | Counter | External API calls |
| `alphavantage_api_latency_seconds` | Histogram | External API latency |
| `app_errors_total` | Counter | Application errors |

## 🧪 Testing the Stack

Generate some traffic to populate the dashboards:

```bash
# Run a simple load test
for i in {1..50}; do
  curl -s http://localhost:3000/api/health > /dev/null
  curl -s http://localhost:3000/api/demo/random > /dev/null
  sleep 0.5
done

# Fetch stock data (check Alpha Vantage rate limits)
curl http://localhost:3000/api/stock/AAPL
curl http://localhost:3000/api/stock/GOOGL
curl http://localhost:3000/api/stock/MSFT
```

## 🛑 Stopping the Stack

```bash
# Stop all services
docker-compose down

# Stop and remove volumes (clean slate)
docker-compose down -v
```

## 📚 Learning Resources

- [Grafana Documentation](https://grafana.com/docs/grafana/latest/)
- [Prometheus Documentation](https://prometheus.io/docs/)
- [Loki Documentation](https://grafana.com/docs/loki/latest/)
- [Tempo Documentation](https://grafana.com/docs/tempo/latest/)
- [OpenTelemetry Node.js](https://opentelemetry.io/docs/instrumentation/js/)

## 📄 License

MIT License - feel free to use this for learning and development!
