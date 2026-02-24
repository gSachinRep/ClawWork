"""
Multi-Agent Dev Team Pipeline

Orchestrator (OpenRouter → Claude Sonnet) decomposes a task and routes it
sequentially through four specialist agents (Groq → Llama-3.3-70b):
  PM → Architect → Developer → Reviewer

Each agent streams tokens in real time via an async emit callback so the
frontend can render live output as the pipeline runs.
"""

import os
from typing import Callable, Awaitable
from openai import AsyncOpenAI

# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------

ORCHESTRATOR_MODEL = "anthropic/claude-sonnet-4-5"
SPECIALIST_MODEL = "llama-3.3-70b-versatile"


def _orchestrator_client() -> AsyncOpenAI:
    return AsyncOpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=os.environ.get("OPENROUTER_API_KEY", ""),
    )


def _specialist_client() -> AsyncOpenAI:
    return AsyncOpenAI(
        base_url="https://api.groq.com/openai/v1",
        api_key=os.environ.get("GROQ_API_KEY", ""),
    )


# ---------------------------------------------------------------------------
# Streaming helper
# ---------------------------------------------------------------------------

async def _stream_agent(
    client: AsyncOpenAI,
    model: str,
    system: str,
    user: str,
    on_token: Callable[[str], Awaitable[None]],
    max_tokens: int = 600,
) -> str:
    """Call the LLM with streaming; emit each token via on_token; return full text."""
    stream = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        stream=True,
        max_tokens=max_tokens,
        temperature=0.7,
    )
    full_output = ""
    async for chunk in stream:
        token = chunk.choices[0].delta.content or ""
        if token:
            full_output += token
            await on_token(token)
    return full_output


# ---------------------------------------------------------------------------
# Agent prompts
# ---------------------------------------------------------------------------

ORCHESTRATOR_SYSTEM = """\
You are the Orchestrator of a software development team.
You receive a feature request and write a crisp team briefing.
Your tone is direct and energising — like a tech lead kicking off a sprint.
Keep it under 80 words."""

ORCHESTRATOR_USER = """\
Feature request: {task}

Your team:
• PM Agent — writes user stories & acceptance criteria
• Architect — designs the technical solution
• Developer — writes the code
• Code Reviewer — reviews and approves

Write the team briefing now."""

# ----

PM_SYSTEM = """\
You are the PM Agent on a software development team.
You translate feature requests into crisp Agile artefacts.
Be specific and technical. Keep the whole response under 90 words."""

PM_USER = """\
Task: {task}
Orchestrator briefing: {orch}

Produce:
**User Story**
As a [user], I want [feature] so that [benefit].

**Acceptance Criteria**
- [ ] …
- [ ] …
- [ ] …

**Definition of Done**
[One sentence]"""

# ----

ARCHITECT_SYSTEM = """\
You are the Software Architect on a development team.
You design clean, pragmatic solutions.
Be precise and concrete. Keep the whole response under 100 words."""

ARCHITECT_USER = """\
Task: {task}
Requirements: {pm}

Produce:
**Technical Approach**
[2–3 sentences]

**Files to Create/Modify**
- `filename.py` — purpose

**Dependencies**
[New packages needed, or "None"]

**Key Implementation Notes**
[1–2 critical decisions]"""

# ----

DEVELOPER_SYSTEM = """\
You are the Developer on a software team.
You write clean, production-quality Python code.
Output ONLY markdown code fence(s) with the filename as an H3 header above each block.
No prose outside the code blocks."""

DEVELOPER_USER = """\
Task: {task}
Architecture: {arch}

Implement the solution. Include imports and brief inline comments on non-obvious lines."""

# ----

REVIEWER_SYSTEM = """\
You are the Code Reviewer on a software team.
You give concise, actionable feedback.
Keep the whole response under 110 words."""

REVIEWER_USER = """\
Task: {task}
Code submitted:
{dev}

Produce:
**Summary**
[One sentence overall assessment]

**✅ Strengths**
- …
- …

**⚠️ Suggestions**
- …

**Verdict:** APPROVED ✅  /  APPROVED WITH SUGGESTIONS 🔔  /  NEEDS REVISION ❌"""


# ---------------------------------------------------------------------------
# Pipeline runner
# ---------------------------------------------------------------------------

async def run_pipeline(task: str, emit: Callable[[dict], Awaitable[None]]) -> None:
    """
    Run the full 5-agent pipeline for *task*.

    Events emitted:
      pipeline_start, agent_start, agent_token, agent_complete,
      edge_flow, pipeline_complete, pipeline_error
    """
    orch_client = _orchestrator_client()
    spec_client = _specialist_client()

    def token_emitter(agent_id: str):
        async def _emit(token: str):
            await emit({"type": "agent_token", "agent": agent_id, "token": token})
        return _emit

    try:
        await emit({"type": "pipeline_start", "task": task})

        # ------------------------------------------------------------------
        # 1. Orchestrator
        # ------------------------------------------------------------------
        await emit({"type": "agent_start", "agent": "orchestrator"})
        orch_out = await _stream_agent(
            orch_client, ORCHESTRATOR_MODEL,
            ORCHESTRATOR_SYSTEM,
            ORCHESTRATOR_USER.format(task=task),
            token_emitter("orchestrator"),
        )
        await emit({"type": "agent_complete", "agent": "orchestrator", "output": orch_out})
        await emit({"type": "edge_flow", "from": "orchestrator", "to": "pm"})

        # ------------------------------------------------------------------
        # 2. PM Agent
        # ------------------------------------------------------------------
        await emit({"type": "agent_start", "agent": "pm"})
        pm_out = await _stream_agent(
            spec_client, SPECIALIST_MODEL,
            PM_SYSTEM,
            PM_USER.format(task=task, orch=orch_out),
            token_emitter("pm"),
        )
        await emit({"type": "agent_complete", "agent": "pm", "output": pm_out})
        await emit({"type": "edge_flow", "from": "pm", "to": "architect"})

        # ------------------------------------------------------------------
        # 3. Architect
        # ------------------------------------------------------------------
        await emit({"type": "agent_start", "agent": "architect"})
        arch_out = await _stream_agent(
            spec_client, SPECIALIST_MODEL,
            ARCHITECT_SYSTEM,
            ARCHITECT_USER.format(task=task, pm=pm_out),
            token_emitter("architect"),
        )
        await emit({"type": "agent_complete", "agent": "architect", "output": arch_out})
        await emit({"type": "edge_flow", "from": "architect", "to": "developer"})

        # ------------------------------------------------------------------
        # 4. Developer
        # ------------------------------------------------------------------
        await emit({"type": "agent_start", "agent": "developer"})
        dev_out = await _stream_agent(
            spec_client, SPECIALIST_MODEL,
            DEVELOPER_SYSTEM,
            DEVELOPER_USER.format(task=task, arch=arch_out),
            token_emitter("developer"),
            max_tokens=900,
        )
        await emit({"type": "agent_complete", "agent": "developer", "output": dev_out})
        await emit({"type": "edge_flow", "from": "developer", "to": "reviewer"})

        # ------------------------------------------------------------------
        # 5. Reviewer
        # ------------------------------------------------------------------
        await emit({"type": "agent_start", "agent": "reviewer"})
        rev_out = await _stream_agent(
            spec_client, SPECIALIST_MODEL,
            REVIEWER_SYSTEM,
            REVIEWER_USER.format(task=task, dev=dev_out),
            token_emitter("reviewer"),
        )
        await emit({"type": "agent_complete", "agent": "reviewer", "output": rev_out})
        await emit({"type": "edge_flow", "from": "reviewer", "to": "output"})

        await emit({"type": "pipeline_complete"})

    except Exception as exc:
        await emit({"type": "pipeline_error", "message": str(exc)})
