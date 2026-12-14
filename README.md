# ⚡ Autocannon Web

**Local HTTP Load Testing & Performance Benchmarking Dashboard**

Autocannon Web is a local web interface for executing, monitoring, and analyzing HTTP load tests powered by [Autocannon](https://github.com/mcollina/autocannon).

It transforms command-line benchmarking into a visual experience, providing real-time performance metrics, historical comparisons, configurable test scenarios, and automated performance validation.

Designed for developers who need practical insights into API performance, response behavior, and system scalability.

## 🚀 Features

### Real-Time Performance Monitoring
- Live requests per second (req/s).
- Average response latency.
- Failed request monitoring.
- Interactive charts with time-based axes.
- Hover-based metric inspection.

### Advanced Load Testing
- Configurable warm-up periods.
- Step-based load testing.
- Multiple concurrency levels.
- Repeated test execution.
- Multiple endpoint testing.
- HAR file support for reproducing HTTP request scenarios.

### Benchmarking & Validation
- Baseline comparison.
- Configurable performance acceptance criteria.
- Automatic pass/fail evaluation.
- Historical test analysis.
- Performance regression visibility.

### Test Management
- Persistent history of the last 50 tests.
- Re-execution of previous tests.
- Test history deletion.
- JSON result export.

### Generator Monitoring
- Real-time load generator utilization monitoring.
- Warning when generator utilization exceeds 90%.

---

## 🆕 What's New in 0.2

Version 0.2 introduces advanced benchmarking capabilities and improved observability.

| Feature | Description |
|---|---|
| Live Metrics | Real-time numerical indicators |
| Interactive Charts | Time-based charts with hover inspection |
| Warm-up | Preliminary execution before measurement |
| Step Load Testing | Progressive concurrency levels |
| Acceptance Criteria | Automated performance validation |
| Multiple Routes | Test multiple HTTP endpoints |
| HAR Support | Import HTTP scenarios from HAR files |
| Test Repetition | Execute tests repeatedly |
| History Management | Re-run and delete historical tests |
| Generator Alert | Warning above 90% utilization |

### Step Load Testing

The application supports progressive concurrency testing using predefined stages:

```text
10 → 50 → 100 → 200
```

This approach helps observe how an HTTP service behaves as concurrent demand increases.

---

## 📦 Requirements

- Node.js 20+
- npm
- An HTTP endpoint you are authorized to test.

## ⚙️ Installation

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/autocannon-web.git
cd autocannon-web
```

Install dependencies:

```bash
npm install
```

Start the application:

```bash
npm start
```

Open your browser:

```text
http://localhost:4000
```

### Custom Port

Configure a different port using `UI_PORT`:

```bash
UI_PORT=5000 npm start
```

---

## 📊 Performance Metrics

| Metric | Purpose |
|---|---|
| Requests/sec | Measures request throughput |
| Average Latency | Measures average response time |
| Latency Percentiles | Identifies response time distribution |
| Failed Requests | Tracks unsuccessful requests |
| HTTP Status Codes | Analyzes server response distribution |
| Generator Utilization | Monitors load generator capacity |

These indicators help identify bottlenecks, performance degradation, and potential scalability limitations.

---

## 📁 Test History & Export

The application stores the latest 50 test executions in:

```text
history.json
```

Historical records support test repetition, deletion, and benchmark comparisons.

Results can also be exported in JSON format for external analysis and reporting.

**Data handling:** The history file stores test configurations, including HTTP headers, request bodies, and HAR data. These may contain sensitive information such as authentication tokens.

The exported JSON results do not include the test configuration.

---

## 🔐 Security Considerations

- The web server listens exclusively on `127.0.0.1`.
- Test only systems you own or have explicit authorization to assess.
- Avoid exposing the local interface to untrusted networks.
- Treat `history.json` as sensitive data.
- Review imported HAR files and remove credentials or session tokens when possible.
- Be aware that load testing can affect service availability and consume significant resources.

---

## 🎯 Project Objectives

Autocannon Web aims to simplify HTTP performance testing through an integrated environment for:

- Load generation and monitoring.
- API performance benchmarking.
- Progressive concurrency analysis.
- Historical performance comparison.
- Automated performance validation.

The goal is to bridge the gap between raw load-testing output and actionable performance insights.

---

## 🛠️ Built With

- [Node.js](https://nodejs.org/)
- [Autocannon](https://github.com/mcollina/autocannon)

---

## 📄 License

See the repository for licensing information.

---

<p align="center">
  **Built for developers who care about performance.** ⚡
</p>