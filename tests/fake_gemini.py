"""
A small local stand-in for the Gemini API, for tests only. No real key, no internet.

It enforces the documented Gemini 3 rules, so the tests fail if we break them:
  - tools must be declared before the model can call one
  - the thought_signature of a tool call must be sent back, or the reply is a 400
  - a tool result must carry the id and name of its call

The model name picks the behaviour: "gemini-3.6-flash" works, "quota" gives 429,
"empty" gives a reply without text, anything else gives 404.

Run by itself:  python tests/fake_gemini.py 8099
"""

import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SIGNATURE = "c2lnbmF0dXJlLWZvci10ZXN0cw=="
CALL_ID = "call-1"
TEST_KEY = "local-test-value"
requests_seen = []


def _reply(parts, finish="STOP"):
    return 200, {"candidates": [{"content": {"role": "model", "parts": parts}, "finishReason": finish}]}


def _error(code, message, status):
    return code, {"error": {"code": code, "message": message, "status": status}}


def answer(model, key, body):
    if key != TEST_KEY:
        return _error(400, "API key not valid. Please pass a valid API key.", "INVALID_ARGUMENT")
    if model == "quota":
        return _error(429, "You exceeded your current quota.", "RESOURCE_EXHAUSTED")
    if model == "empty":
        return _reply([], "UNEXPECTED_TOOL_CALL")
    if model != "gemini-3.6-flash":
        return _error(404, f"models/{model} is not found.", "NOT_FOUND")

    if body.get("generationConfig", {}).get("responseMimeType") == "application/json":
        return _reply([{"text": json.dumps({
            "priority_level": "WARNING",
            "executive_summary": "FAKE GEMINI summary: stock < 10 days & falling.",
            "recommended_action": "FAKE GEMINI action.",
            "financial_risk_narrative": "FAKE GEMINI risk.",
            "model_rationale": "FAKE GEMINI rationale.",
        })}])

    contents = body["contents"]
    last = contents[-1]["parts"]
    results = [p["functionResponse"] for p in last if "functionResponse" in p]
    if results:
        call = contents[-2]["parts"][0]
        if call.get("thoughtSignature") != SIGNATURE:
            return _error(400, "Function call is missing a thought_signature.", "INVALID_ARGUMENT")
        if results[0].get("id") != CALL_ID or results[0]["name"] != call["functionCall"]["name"]:
            return _error(400, "Function response does not match the call.", "INVALID_ARGUMENT")
        return _reply([{"text": "private thought", "thought": True},
                       {"text": f"FAKE GEMINI answer after calling **{results[0]['name']}**."}])

    names = [d["name"] for t in body.get("tools", []) for d in t.get("functionDeclarations", [])]
    if not names:
        return _reply([{"text": "1. **Procurement**: FAKE GEMINI step one.\n"
                                "2. **Production Scheduling**: FAKE GEMINI step two.\n"
                                "3. **Risk Mitigation**: FAKE GEMINI step three."}])
    name = "check_inventory_status" if "check_inventory_status" in names else names[0]
    args = {} if name == "list_available_skus" else {"sku_id": "SKU001"}
    return _reply([{"functionCall": {"id": CALL_ID, "name": name, "args": args},
                    "thoughtSignature": SIGNATURE}])


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        model = self.path.split("/models/")[1].split(":")[0]
        requests_seen.append({"model": model, "body": body})
        code, payload = answer(model, self.headers.get("x-goog-api-key"), body)
        data = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


def start(port=0):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
