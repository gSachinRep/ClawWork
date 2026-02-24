import { useState, useCallback, useRef, useEffect } from 'react'
import {
  ReactFlow,
  Background,
  useNodesState,
  useEdgesState,
  MarkerType,
  Panel,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Play, Square, Zap, CheckCircle, AlertCircle, Loader2, ChevronRight } from 'lucide-react'

// ---------------------------------------------------------------------------
// Agent config
// ---------------------------------------------------------------------------

const AGENTS = {
  orchestrator: {
    label: 'Orchestrator',
    subtitle: 'Claude Sonnet',
    emoji: '🧠',
    color: '#06b6d4',
    bg: 'rgba(6,182,212,0.08)',
    border: '#06b6d4',
  },
  pm: {
    label: 'PM Agent',
    subtitle: 'Llama 3.3 70b',
    emoji: '📋',
    color: '#a855f7',
    bg: 'rgba(168,85,247,0.08)',
    border: '#a855f7',
  },
  architect: {
    label: 'Architect',
    subtitle: 'Llama 3.3 70b',
    emoji: '🏗️',
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.08)',
    border: '#f59e0b',
  },
  developer: {
    label: 'Developer',
    subtitle: 'Llama 3.3 70b',
    emoji: '💻',
    color: '#22c55e',
    bg: 'rgba(34,197,94,0.08)',
    border: '#22c55e',
  },
  reviewer: {
    label: 'Reviewer',
    subtitle: 'Llama 3.3 70b',
    emoji: '🔍',
    color: '#f43f5e',
    bg: 'rgba(244,63,94,0.08)',
    border: '#f43f5e',
  },
}

const PIPELINE_ORDER = ['orchestrator', 'pm', 'architect', 'developer', 'reviewer']

// ---------------------------------------------------------------------------
// Custom node component
// ---------------------------------------------------------------------------

function AgentNode({ data }) {
  const { agentId, status } = data
  const cfg = AGENTS[agentId]
  if (!cfg) return null

  const isIdle = status === 'idle'
  const isActive = status === 'active'
  const isDone = status === 'done'

  return (
    <div
      style={{
        width: 150,
        background: isDone ? `rgba(34,197,94,0.07)` : isActive ? cfg.bg : 'rgba(15,23,42,0.9)',
        border: `2px solid ${isDone ? '#22c55e' : isActive ? cfg.color : '#334155'}`,
        borderRadius: 14,
        padding: '14px 12px',
        position: 'relative',
        transition: 'all 0.3s ease',
        boxShadow: isActive
          ? `0 0 20px ${cfg.color}55, 0 0 40px ${cfg.color}22`
          : isDone
          ? '0 0 12px rgba(34,197,94,0.3)'
          : '0 2px 8px rgba(0,0,0,0.4)',
      }}
    >
      {/* Pulsing ring when active */}
      {isActive && (
        <div
          style={{
            position: 'absolute',
            inset: -6,
            borderRadius: 18,
            border: `2px solid ${cfg.color}`,
            animation: 'pulse-ring 1.5s ease-in-out infinite',
            opacity: 0.5,
          }}
        />
      )}

      {/* Emoji */}
      <div style={{ fontSize: 26, textAlign: 'center', marginBottom: 6 }}>
        {cfg.emoji}
      </div>

      {/* Label */}
      <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: 13, textAlign: 'center', marginBottom: 2 }}>
        {cfg.label}
      </div>
      <div style={{ color: '#64748b', fontSize: 10, textAlign: 'center', marginBottom: 8 }}>
        {cfg.subtitle}
      </div>

      {/* Status indicator */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 4 }}>
        {isIdle && (
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#334155' }} />
        )}
        {isActive && (
          <div style={{ color: cfg.color, animation: 'spin 1s linear infinite', display: 'flex' }}>
            <Loader2 size={14} />
          </div>
        )}
        {isDone && (
          <CheckCircle size={14} color="#22c55e" />
        )}
        <span style={{
          fontSize: 10,
          color: isDone ? '#22c55e' : isActive ? cfg.color : '#475569',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.05em',
        }}>
          {status}
        </span>
      </div>

      {/* React Flow handles (invisible but required) */}
      <div
        className="react-flow__handle react-flow__handle-left"
        style={{ background: 'transparent', border: 'none', width: 8, height: 8, left: -4 }}
      />
      <div
        className="react-flow__handle react-flow__handle-right"
        style={{ background: 'transparent', border: 'none', width: 8, height: 8, right: -4 }}
      />
    </div>
  )
}

function TerminalNode({ data }) {
  const { type: nodeType } = data
  const isInput = nodeType === 'input'
  return (
    <div style={{
      width: 80,
      background: 'rgba(15,23,42,0.9)',
      border: '2px solid #1e293b',
      borderRadius: 40,
      padding: '10px 6px',
      textAlign: 'center',
    }}>
      <div style={{ fontSize: 18, marginBottom: 2 }}>{isInput ? '⚡' : '✅'}</div>
      <div style={{ color: '#64748b', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {isInput ? 'Input' : 'Output'}
      </div>
      <div
        className={`react-flow__handle ${isInput ? 'react-flow__handle-right' : 'react-flow__handle-left'}`}
        style={{ background: 'transparent', border: 'none', width: 8, height: 8, [isInput ? 'right' : 'left']: -4 }}
      />
    </div>
  )
}

const nodeTypes = {
  agentNode: AgentNode,
  terminalNode: TerminalNode,
}

// ---------------------------------------------------------------------------
// Initial graph
// ---------------------------------------------------------------------------

const SPACING = 210
const Y = 80

const INITIAL_NODES = [
  { id: 'input',        type: 'terminalNode', position: { x: 0, y: Y + 10 },          data: { type: 'input' },                        draggable: false },
  { id: 'orchestrator', type: 'agentNode',    position: { x: 130, y: Y },              data: { agentId: 'orchestrator', status: 'idle' }, draggable: false },
  { id: 'pm',           type: 'agentNode',    position: { x: 130 + SPACING, y: Y },    data: { agentId: 'pm', status: 'idle' },          draggable: false },
  { id: 'architect',    type: 'agentNode',    position: { x: 130 + SPACING * 2, y: Y },data: { agentId: 'architect', status: 'idle' },   draggable: false },
  { id: 'developer',    type: 'agentNode',    position: { x: 130 + SPACING * 3, y: Y },data: { agentId: 'developer', status: 'idle' },   draggable: false },
  { id: 'reviewer',     type: 'agentNode',    position: { x: 130 + SPACING * 4, y: Y },data: { agentId: 'reviewer', status: 'idle' },    draggable: false },
  { id: 'output',       type: 'terminalNode', position: { x: 130 + SPACING * 5 + 10, y: Y + 10 }, data: { type: 'output' },             draggable: false },
]

function makeEdge(source, target, animated = false, color = '#1e293b') {
  return {
    id: `e-${source}-${target}`,
    source,
    target,
    sourceHandle: null,
    targetHandle: null,
    animated,
    style: { stroke: color, strokeWidth: 2 },
    markerEnd: { type: MarkerType.ArrowClosed, color },
  }
}

const INITIAL_EDGES = [
  makeEdge('input', 'orchestrator'),
  makeEdge('orchestrator', 'pm'),
  makeEdge('pm', 'architect'),
  makeEdge('architect', 'developer'),
  makeEdge('developer', 'reviewer'),
  makeEdge('reviewer', 'output'),
]

// ---------------------------------------------------------------------------
// Markdown-lite renderer (bold + code blocks)
// ---------------------------------------------------------------------------

function MiniMarkdown({ text, agentColor }) {
  const lines = text.split('\n')
  let inCode = false
  const elements = []
  let codeLines = []

  lines.forEach((line, i) => {
    if (line.startsWith('```')) {
      if (inCode) {
        elements.push(
          <pre key={`code-${i}`} style={{
            background: 'rgba(0,0,0,0.4)',
            border: '1px solid #1e293b',
            borderRadius: 6,
            padding: '8px 10px',
            margin: '6px 0',
            fontSize: 11,
            color: '#7dd3fc',
            overflowX: 'auto',
            whiteSpace: 'pre',
          }}>
            {codeLines.join('\n')}
          </pre>
        )
        codeLines = []
        inCode = false
      } else {
        inCode = true
      }
      return
    }
    if (inCode) { codeLines.push(line); return }

    // Bold **text**
    const parts = line.split(/(\*\*[^*]+\*\*)/)
    const rendered = parts.map((p, j) =>
      p.startsWith('**') ? (
        <strong key={j} style={{ color: agentColor, fontWeight: 700 }}>
          {p.slice(2, -2)}
        </strong>
      ) : p
    )

    if (line.startsWith('###')) {
      elements.push(<div key={i} style={{ color: '#94a3b8', fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: 10, marginBottom: 4 }}>{line.slice(3).trim()}</div>)
    } else if (line.startsWith('- [ ]') || line.startsWith('- [x]')) {
      elements.push(
        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, margin: '2px 0' }}>
          <span style={{ color: agentColor, marginTop: 1 }}>☐</span>
          <span style={{ color: '#cbd5e1', fontSize: 12 }}>{line.slice(6)}</span>
        </div>
      )
    } else if (line.startsWith('- ') || line.startsWith('• ')) {
      elements.push(
        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, margin: '2px 0' }}>
          <span style={{ color: agentColor }}>›</span>
          <span style={{ color: '#cbd5e1', fontSize: 12 }}>{line.slice(2)}</span>
        </div>
      )
    } else if (line === '') {
      elements.push(<div key={i} style={{ height: 4 }} />)
    } else {
      elements.push(
        <div key={i} style={{ color: '#cbd5e1', fontSize: 12, lineHeight: '1.6' }}>
          {rendered}
        </div>
      )
    }
  })

  return <div>{elements}</div>
}

// ---------------------------------------------------------------------------
// Output panel — one card per agent
// ---------------------------------------------------------------------------

function AgentCard({ agentId, status, tokens }) {
  const cfg = AGENTS[agentId]
  const endRef = useRef(null)

  useEffect(() => {
    if (status === 'active') endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [tokens, status])

  return (
    <div style={{
      borderRadius: 10,
      border: `1px solid ${status === 'idle' ? '#1e293b' : status === 'active' ? cfg.color : '#22c55e'}`,
      overflow: 'hidden',
      transition: 'border-color 0.3s ease',
      marginBottom: 12,
      boxShadow: status === 'active' ? `0 0 14px ${cfg.color}33` : 'none',
    }}>
      {/* Card header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        background: status === 'idle' ? '#0f172a' : status === 'active' ? cfg.bg : 'rgba(34,197,94,0.06)',
        borderBottom: `1px solid ${status === 'idle' ? '#1e293b' : cfg.color}33`,
      }}>
        <span style={{ fontSize: 18 }}>{cfg.emoji}</span>
        <div style={{ flex: 1 }}>
          <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: 13 }}>{cfg.label}</div>
          <div style={{ color: '#475569', fontSize: 10 }}>{cfg.subtitle}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {status === 'active' && <Loader2 size={13} color={cfg.color} style={{ animation: 'spin 1s linear infinite' }} />}
          {status === 'done' && <CheckCircle size={13} color="#22c55e" />}
          <span style={{
            fontSize: 10,
            color: status === 'done' ? '#22c55e' : status === 'active' ? cfg.color : '#475569',
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
          }}>
            {status}
          </span>
        </div>
      </div>

      {/* Card body */}
      {tokens && (
        <div style={{
          padding: '12px 14px',
          background: '#080f1e',
          maxHeight: 260,
          overflowY: 'auto',
          fontFamily: status === 'active' ? 'inherit' : 'inherit',
        }}>
          <MiniMarkdown text={tokens} agentColor={cfg.color} />
          {status === 'active' && (
            <span style={{
              display: 'inline-block',
              width: 8,
              height: 14,
              background: cfg.color,
              marginLeft: 2,
              verticalAlign: 'text-bottom',
              animation: 'blink 0.8s step-end infinite',
            }} />
          )}
          <div ref={endRef} />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// DEMO TASK suggestions
// ---------------------------------------------------------------------------

const DEMO_TASKS = [
  'Add a /health endpoint with CPU, memory and uptime metrics to the FastAPI API',
  'Add JWT authentication middleware to protect the FastAPI API endpoints',
  'Add request-level rate limiting (100 req/min per IP) to the FastAPI server',
]

// ---------------------------------------------------------------------------
// Main DevTeam page
// ---------------------------------------------------------------------------

export default function DevTeam() {
  const [task, setTask] = useState(DEMO_TASKS[0])
  const [running, setRunning] = useState(false)
  const [pipelineStatus, setPipelineStatus] = useState('idle') // idle | running | done | error
  const [errorMsg, setErrorMsg] = useState('')
  const [agentOutputs, setAgentOutputs] = useState({}) // agentId → accumulated text
  const [agentStatuses, setAgentStatuses] = useState(
    Object.fromEntries(PIPELINE_ORDER.map(id => [id, 'idle']))
  )

  const wsRef = useRef(null)
  const [nodes, setNodes, onNodesChange] = useNodesState(INITIAL_NODES)
  const [edges, setEdges, onEdgesChange] = useEdgesState(INITIAL_EDGES)

  // ---- helpers -----

  const setNodeStatus = useCallback((agentId, status) => {
    setNodes(prev => prev.map(n =>
      n.id === agentId ? { ...n, data: { ...n.data, status } } : n
    ))
    setAgentStatuses(prev => ({ ...prev, [agentId]: status }))
  }, [setNodes])

  const animateEdge = useCallback((from, to) => {
    const cfg = AGENTS[from] || {}
    const color = cfg.color || '#22c55e'
    setEdges(prev => prev.map(e =>
      e.id === `e-${from}-${to}`
        ? { ...e, animated: true, style: { ...e.style, stroke: color, strokeWidth: 3 } }
        : e
    ))
  }, [setEdges])

  const resetGraph = useCallback(() => {
    setNodes(INITIAL_NODES)
    setEdges(INITIAL_EDGES)
    setAgentOutputs({})
    setAgentStatuses(Object.fromEntries(PIPELINE_ORDER.map(id => [id, 'idle'])))
    setErrorMsg('')
  }, [setNodes, setEdges])

  // ---- WebSocket message handler ----

  const handleEvent = useCallback((event) => {
    switch (event.type) {
      case 'pipeline_start':
        setPipelineStatus('running')
        break

      case 'agent_start':
        setNodeStatus(event.agent, 'active')
        setAgentOutputs(prev => ({ ...prev, [event.agent]: prev[event.agent] || '' }))
        break

      case 'agent_token':
        setAgentOutputs(prev => ({
          ...prev,
          [event.agent]: (prev[event.agent] || '') + event.token,
        }))
        break

      case 'agent_complete':
        setNodeStatus(event.agent, 'done')
        break

      case 'edge_flow':
        animateEdge(event.from, event.to)
        break

      case 'pipeline_complete':
        setPipelineStatus('done')
        setRunning(false)
        break

      case 'pipeline_error':
        setPipelineStatus('error')
        setErrorMsg(event.message || 'Unknown error')
        setRunning(false)
        break

      default:
        break
    }
  }, [setNodeStatus, animateEdge])

  // ---- Run / Stop ----

  const handleRun = useCallback(() => {
    if (!task.trim()) return
    resetGraph()
    setPipelineStatus('idle')
    setRunning(true)

    // Use window.location.host so the Vite proxy forwards /ws/* → backend:8000
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const wsUrl = `${protocol}//${window.location.host}/ws/devteam`

    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'run', task: task.trim() }))
    }

    ws.onmessage = (msg) => {
      try {
        const event = JSON.parse(msg.data)
        handleEvent(event)
      } catch (_) {}
    }

    ws.onerror = () => {
      setPipelineStatus('error')
      setErrorMsg('WebSocket connection failed. Start the backend: PYTHONPATH=$(pwd) python3 livebench/api/server.py')
      setRunning(false)
    }

    ws.onclose = () => {
      if (running) {
        setRunning(false)
      }
    }
  }, [task, resetGraph, handleEvent, running])

  const handleStop = useCallback(() => {
    wsRef.current?.close()
    setRunning(false)
    setPipelineStatus('idle')
    resetGraph()
  }, [resetGraph])

  // Cleanup on unmount
  useEffect(() => () => wsRef.current?.close(), [])

  // ---- Render ----

  const activeAgents = PIPELINE_ORDER.filter(id => agentOutputs[id] !== undefined)

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      background: '#020817',
      color: '#f1f5f9',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    }}>

      {/* ---- Header ---- */}
      <div style={{
        padding: '16px 24px',
        borderBottom: '1px solid #0f172a',
        background: '#020817',
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        flexShrink: 0,
      }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <Zap size={18} color="#06b6d4" />
            <span style={{ color: '#f1f5f9', fontWeight: 800, fontSize: 16, letterSpacing: '-0.01em' }}>
              Multi-Agent Dev Team
            </span>
            <span style={{
              fontSize: 10,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 20,
              background: 'rgba(6,182,212,0.12)',
              color: '#06b6d4',
              border: '1px solid rgba(6,182,212,0.3)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
            }}>
              PoC
            </span>
          </div>
          <div style={{ color: '#475569', fontSize: 11 }}>
            Orchestrator → PM → Architect → Developer → Reviewer
          </div>
        </div>

        {/* Status badge */}
        {pipelineStatus !== 'idle' && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 12px',
            borderRadius: 20,
            background: pipelineStatus === 'running' ? 'rgba(6,182,212,0.1)' :
                        pipelineStatus === 'done' ? 'rgba(34,197,94,0.1)' :
                        'rgba(244,63,94,0.1)',
            border: `1px solid ${pipelineStatus === 'running' ? '#06b6d4' :
                                  pipelineStatus === 'done' ? '#22c55e' : '#f43f5e'}44`,
          }}>
            {pipelineStatus === 'running' && <Loader2 size={12} color="#06b6d4" style={{ animation: 'spin 1s linear infinite' }} />}
            {pipelineStatus === 'done' && <CheckCircle size={12} color="#22c55e" />}
            {pipelineStatus === 'error' && <AlertCircle size={12} color="#f43f5e" />}
            <span style={{
              fontSize: 11,
              fontWeight: 600,
              color: pipelineStatus === 'running' ? '#06b6d4' :
                     pipelineStatus === 'done' ? '#22c55e' : '#f43f5e',
            }}>
              {pipelineStatus === 'running' ? 'Pipeline Running' :
               pipelineStatus === 'done' ? 'Pipeline Complete' : 'Error'}
            </span>
          </div>
        )}
      </div>

      {/* ---- Task input bar ---- */}
      <div style={{
        padding: '12px 24px',
        background: '#030d1f',
        borderBottom: '1px solid #0f172a',
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
          <input
            value={task}
            onChange={e => setTask(e.target.value)}
            disabled={running}
            placeholder="Describe the software task…"
            style={{
              width: '100%',
              background: '#0f172a',
              border: '1px solid #1e293b',
              borderRadius: 8,
              padding: '10px 14px',
              color: '#f1f5f9',
              fontSize: 13,
              outline: 'none',
              boxSizing: 'border-box',
              transition: 'border-color 0.2s',
            }}
            onFocus={e => (e.target.style.borderColor = '#06b6d4')}
            onBlur={e => (e.target.style.borderColor = '#1e293b')}
          />
          {/* Quick-pick chips */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {DEMO_TASKS.map((t, i) => (
              <button
                key={i}
                onClick={() => !running && setTask(t)}
                style={{
                  background: task === t ? 'rgba(6,182,212,0.12)' : 'transparent',
                  border: `1px solid ${task === t ? '#06b6d4' : '#1e293b'}`,
                  borderRadius: 20,
                  padding: '3px 10px',
                  color: task === t ? '#06b6d4' : '#475569',
                  fontSize: 10,
                  cursor: running ? 'default' : 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {i === 0 ? '⚡ Health check' : i === 1 ? '🔐 JWT auth' : '🚦 Rate limiting'}
              </button>
            ))}
          </div>
        </div>

        {running ? (
          <button
            onClick={handleStop}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 20px',
              background: 'rgba(244,63,94,0.1)',
              border: '1px solid #f43f5e55',
              borderRadius: 8,
              color: '#f43f5e',
              fontWeight: 700, fontSize: 13,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <Square size={14} fill="#f43f5e" />
            Stop
          </button>
        ) : (
          <button
            onClick={handleRun}
            disabled={!task.trim()}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '10px 24px',
              background: task.trim() ? 'linear-gradient(135deg, #06b6d4, #0ea5e9)' : '#1e293b',
              border: 'none',
              borderRadius: 8,
              color: task.trim() ? '#fff' : '#475569',
              fontWeight: 700, fontSize: 13,
              cursor: task.trim() ? 'pointer' : 'not-allowed',
              flexShrink: 0,
              boxShadow: task.trim() ? '0 4px 14px rgba(6,182,212,0.3)' : 'none',
              transition: 'all 0.2s',
            }}
          >
            <Play size={14} fill="#fff" />
            Run Pipeline
          </button>
        )}
      </div>

      {/* ---- Main content: flow + output panel ---- */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* React Flow canvas */}
        <div style={{ flex: 1, position: 'relative', background: '#020817' }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.3 }}
            minZoom={0.4}
            maxZoom={1.5}
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            panOnDrag={true}
            zoomOnScroll={true}
            style={{ background: '#020817' }}
          >
            <Background color="#0f172a" gap={24} size={1} />
            <Panel position="bottom-left">
              <div style={{ color: '#1e293b', fontSize: 10, userSelect: 'none' }}>
                scroll to zoom · drag to pan
              </div>
            </Panel>
          </ReactFlow>

          {/* Error overlay */}
          {pipelineStatus === 'error' && (
            <div style={{
              position: 'absolute',
              bottom: 16, left: '50%', transform: 'translateX(-50%)',
              background: 'rgba(244,63,94,0.12)',
              border: '1px solid #f43f5e55',
              borderRadius: 8,
              padding: '10px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              maxWidth: 420,
            }}>
              <AlertCircle size={14} color="#f43f5e" />
              <span style={{ color: '#f43f5e', fontSize: 12 }}>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Right output panel */}
        <div style={{
          width: 380,
          borderLeft: '1px solid #0f172a',
          background: '#030d1f',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          flexShrink: 0,
        }}>
          <div style={{
            padding: '12px 16px',
            borderBottom: '1px solid #0f172a',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexShrink: 0,
          }}>
            <ChevronRight size={14} color="#475569" />
            <span style={{ color: '#64748b', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Agent Output
            </span>
            {activeAgents.length > 0 && (
              <span style={{
                marginLeft: 'auto',
                fontSize: 10,
                color: '#475569',
                background: '#0f172a',
                border: '1px solid #1e293b',
                borderRadius: 10,
                padding: '2px 7px',
              }}>
                {activeAgents.length} / {PIPELINE_ORDER.length}
              </span>
            )}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px' }}>
            {activeAgents.length === 0 && pipelineStatus === 'idle' && (
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                gap: 12,
                opacity: 0.4,
              }}>
                <Zap size={32} color="#475569" />
                <div style={{ color: '#475569', fontSize: 12, textAlign: 'center', lineHeight: '1.6' }}>
                  Enter a task and click<br /><strong>Run Pipeline</strong> to start
                </div>
              </div>
            )}

            {PIPELINE_ORDER.filter(id => agentStatuses[id] !== 'idle').map(id => (
              <AgentCard
                key={id}
                agentId={id}
                status={agentStatuses[id]}
                tokens={agentOutputs[id] || ''}
              />
            ))}
          </div>
        </div>
      </div>

      {/* CSS animations */}
      <style>{`
        @keyframes pulse-ring {
          0%   { transform: scale(1);    opacity: 0.6; }
          50%  { transform: scale(1.06); opacity: 0.2; }
          100% { transform: scale(1);    opacity: 0.6; }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0; }
        }
        .react-flow__edge-path {
          transition: stroke 0.4s ease, stroke-width 0.3s ease;
        }
        .react-flow__node { cursor: default !important; }
      `}</style>
    </div>
  )
}
