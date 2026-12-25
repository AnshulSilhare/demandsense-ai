"""
DemandSense AI — Shared Gemini access
=====================================
The only file that talks to Google Gemini. It uses the current `google-genai`
library (the older `google-generativeai` is no longer maintained).

Every caller follows the same rule: if anything here raises, use the rule-based
engine and label the answer as rule-based.

Author: Anshul Silhare
"""

import json
import logging
import os
import re
from typing import List, Optional

logger = logging.getLogger("demandsense.gemini")

DEFAULT_MODEL = "gemini-3.6-flash"

# Values of the "engine" field sent to the screen.
ENGINE_GEMINI = "gemini"
ENGINE_RULES = "rule_based"

REQUEST_TIMEOUT_MS = 40_000   # one Gemini request
MAX_TOOL_RESULT_CHARS = 8_000


class GeminiError(RuntimeError):
    """Gemini replied, but not with a usable answer."""


def get_api_key(explicit: Optional[str] = None) -> Optional[str]:
    """Return the API key, or None if it is missing or still the .env.example text."""
    key = (explicit or os.environ.get("GEMINI_API_KEY") or "").strip().strip("\"'")
    if not key or key.startswith("your"):
        return None
    return key


def get_model_name() -> str:
    return (os.environ.get("GEMINI_MODEL") or "").strip() or DEFAULT_MODEL


def make_client(api_key: str):
    from google import genai
    from google.genai import types

    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=REQUEST_TIMEOUT_MS,
            # One quick retry for a short Google outage. Quota errors (429) are not retried.
            retry_options=types.HttpRetryOptions(
                attempts=2, initial_delay=1.0, http_status_codes=[500, 502, 503, 504]
            ),
        ),
    )


def describe_error(exc: Exception, api_key: Optional[str] = None) -> str:
    """One log line that says why Gemini was not used. Never contains the key."""
    text = " ".join(str(exc).split())
    if api_key:
        text = text.replace(api_key, "[key hidden]")
    text = re.sub(r"AIza[\w\-]+", "[key hidden]", text)

    code = getattr(exc, "code", None)
    if code == 404:
        hint = f"model '{get_model_name()}' not found, check GEMINI_MODEL"
    elif code == 429:
        hint = "quota or rate limit reached"
    elif code in (401, 403) or "api key" in text.lower():
        hint = "API key rejected, check GEMINI_API_KEY"
    elif "timeout" in type(exc).__name__.lower():
        hint = "Gemini took too long"
    else:
        hint = "see details"
    return f"{hint} | {type(exc).__name__}: {text[:300]}"


def build_tools(schemas: List[dict]):
    """Turn the ToolRegistry schemas into Gemini tools. Errors are raised, not hidden."""
    from google.genai import types

    if not schemas:
        return None
    return [types.Tool(function_declarations=[
        types.FunctionDeclaration(
            name=s["name"],
            description=s["description"],
            parameters_json_schema=s["parameters"],
        )
        for s in schemas
    ])]


def _response_text(response) -> str:
    """Join the visible text of a reply (skips the model's private thoughts)."""
    if not response.candidates or not response.candidates[0].content:
        return ""
    parts = response.candidates[0].content.parts or []
    return "".join(p.text for p in parts if p.text and not p.thought).strip()


def _why_empty(response) -> str:
    if response.candidates:
        return f"no text in reply, finish_reason={response.candidates[0].finish_reason}"
    return f"no reply, prompt_feedback={response.prompt_feedback}"


def _tool_response(result_str: str) -> dict:
    if len(result_str) > MAX_TOOL_RESULT_CHARS:
        return {"result": result_str[:MAX_TOOL_RESULT_CHARS] + "... [truncated]"}
    data = json.loads(result_str)
    return data if isinstance(data, dict) else {"result": data}


async def run_with_tools(
    api_key: str,
    system_prompt: str,
    message: str,
    registry,
    tool_names: Optional[List[str]] = None,
    history: Optional[list] = None,
    max_steps: int = 6,
    defaults: Optional[dict] = None,
) -> dict:
    """
    Ask Gemini a question and let it call our tools until it answers in text.

    Returns {"text", "steps", "tools_called"}. Raises if there is no text answer.
    `history` is a list of (question, answer) text pairs.
    `defaults` are the settings chosen on the page. A tool gets them when Gemini leaves them out.
    """
    from google.genai import types

    schemas = [s for s in registry.get_tool_schemas()
               if tool_names is None or s["name"] in tool_names]
    allowed = {s["name"] for s in schemas}
    takes = {s["name"]: s["parameters"].get("properties", {}) for s in schemas}

    def config(allow_tools: bool):
        return types.GenerateContentConfig(
            system_instruction=system_prompt,
            tools=build_tools(schemas),
            tool_config=types.ToolConfig(function_calling_config=types.FunctionCallingConfig(
                mode="AUTO" if allow_tools else "NONE"
            )),
            automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        )

    contents = []
    for question, answer in history or []:
        contents.append(types.Content(role="user", parts=[types.Part(text=question)]))
        contents.append(types.Content(role="model", parts=[types.Part(text=answer)]))
    contents.append(types.Content(role="user", parts=[types.Part(text=message)]))

    steps, tools_called = [], []
    async with make_client(api_key).aio as client:
        for step in range(max_steps):
            # On the last step tools are switched off, so Gemini has to answer.
            response = await client.models.generate_content(
                model=get_model_name(),
                contents=contents,
                config=config(allow_tools=step < max_steps - 1),
            )
            calls = response.function_calls or []
            if not calls:
                text = _response_text(response)
                if not text:
                    raise GeminiError(_why_empty(response))
                return {"text": text, "steps": steps, "tools_called": tools_called}

            # Send Gemini's reply back unchanged: it holds the thought_signature
            # that Gemini 3 models require after a tool call.
            contents.append(response.candidates[0].content)

            answers = []
            for call in calls:
                args = {k: int(v) if isinstance(v, float) and v.is_integer() else v
                        for k, v in (call.args or {}).items()}
                if call.name in allowed:
                    # Not for optional products: "festivals for all products" must stay possible
                    needed = next(s for s in schemas if s["name"] == call.name)["parameters"].get("required", [])
                    args = {**{k: v for k, v in (defaults or {}).items()
                               if k in takes[call.name] and (k != "sku_id" or k in needed)}, **args}
                    result_str = registry.call(call.name, args)
                else:
                    result_str = json.dumps({"error": f"Tool '{call.name}' is not available."})
                tools_called.append(call.name)
                steps.append({"type": "tool_call", "tool": call.name, "args": args})
                steps.append({"type": "tool_result", "tool": call.name, "result": result_str[:3000]})
                answers.append(types.Part(function_response=types.FunctionResponse(
                    id=call.id, name=call.name, response=_tool_response(result_str)
                )))
            contents.append(types.Content(role="user", parts=answers))

    raise GeminiError(f"no answer after {max_steps} steps")


async def generate_text(api_key: str, system_prompt: str, message: str) -> str:
    """One question, one text answer, no tools."""
    from google.genai import types

    async with make_client(api_key).aio as client:
        response = await client.models.generate_content(
            model=get_model_name(),
            contents=message,
            config=types.GenerateContentConfig(system_instruction=system_prompt),
        )
    text = _response_text(response)
    if not text:
        raise GeminiError(_why_empty(response))
    return text


def generate_json(api_key: str, prompt: str, schema):
    """One question, answered as JSON that matches the given pydantic class."""
    from google.genai import types

    with make_client(api_key) as client:
        response = client.models.generate_content(
            model=get_model_name(),
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=schema,
            ),
        )
    text = _response_text(response)
    if not text:
        raise GeminiError(_why_empty(response))
    return schema.model_validate_json(text)
