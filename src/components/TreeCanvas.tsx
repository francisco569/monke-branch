import { useEffect, useMemo, useRef, useState } from 'react'
import type { Tree, TreeNode } from '../lib/store.ts'

interface TreeCanvasProps {
  tree: Tree
  nodes: TreeNode[]
  playingNodeId?: string | null
  replyingNodeId?: string | null
  disabled?: boolean
  onPlayNode: (nodeId: string, blobKey: string) => void
  onReplyNode: (nodeId: string) => void
  onPlayBranch?: (nodeId: string) => void
}

interface Position {
  x: number
  y: number
}

interface PointerState {
  pointerId: number
  nodeId: string | null
  startX: number
  startY: number
  currentX: number
  currentY: number
  startTime: number
  startPan: Position
  timer: ReturnType<typeof setTimeout> | null
  hasMoved: boolean
  didLongPress: boolean
}

const NODE_SIZE = 44
const LEVEL_HEIGHT = 90
const HORIZONTAL_GAP = 24
const LONG_PRESS_MS = 500
const MOVE_THRESHOLD_PX = 10
const ANIMATION_MS = 350

function computeLayout(
  rootId: string,
  nodes: TreeNode[]
): { positions: Map<string, Position>; childrenMap: Map<string, TreeNode[]> } {
  const positions = new Map<string, Position>()
  const childrenMap = new Map<string, TreeNode[]>()

  for (const node of nodes) {
    if (node.parentId) {
      const list = childrenMap.get(node.parentId) ?? []
      list.push(node)
      childrenMap.set(node.parentId, list)
    }
  }

  function subtreeWidth(nodeId: string): number {
    const children = childrenMap.get(nodeId) ?? []
    if (children.length === 0) return NODE_SIZE + HORIZONTAL_GAP
    let width = 0
    for (const child of children) {
      width += subtreeWidth(child.id)
    }
    return width
  }

  function placeNode(nodeId: string, x: number, y: number) {
    positions.set(nodeId, { x, y })
    const children = childrenMap.get(nodeId) ?? []
    if (children.length === 0) return

    const totalWidth = subtreeWidth(nodeId)
    let currentX = x - totalWidth / 2 + NODE_SIZE / 2 + HORIZONTAL_GAP / 2

    for (const child of children) {
      const childWidth = subtreeWidth(child.id)
      const childX = currentX + childWidth / 2 - NODE_SIZE / 2 - HORIZONTAL_GAP / 2
      placeNode(child.id, childX, y + LEVEL_HEIGHT)
      currentX += childWidth
    }
  }

  placeNode(rootId, 0, 0)
  return { positions, childrenMap }
}

function useAnimatedPositions(tree: Tree, nodes: TreeNode[]) {
  const targetPositions = useMemo(() => computeLayout(tree.rootNodeId, nodes).positions, [tree.rootNodeId, nodes])
  const [renderPositions, setRenderPositions] = useState<Map<string, Position>>(() => new Map(targetPositions))
  const stableRef = useRef<Map<string, Position>>(new Map(targetPositions))
  const animRef = useRef<number | null>(null)
  const nodesRef = useRef<TreeNode[]>(nodes)
  nodesRef.current = nodes

  useEffect(() => {
    const start = new Map(stableRef.current)
    const startTime = performance.now()
    if (animRef.current) cancelAnimationFrame(animRef.current)

    const animate = (now: number) => {
      const elapsed = now - startTime
      const t = Math.min(1, elapsed / ANIMATION_MS)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = new Map<string, Position>()

      for (const [id, tp] of targetPositions.entries()) {
        const sp = start.get(id)
        if (sp) {
          next.set(id, {
            x: sp.x + (tp.x - sp.x) * eased,
            y: sp.y + (tp.y - sp.y) * eased,
          })
        } else {
          const node = nodesRef.current.find((n) => n.id === id)
          const parentId = node?.parentId
          const parentStart = parentId ? start.get(parentId) ?? targetPositions.get(parentId) ?? tp : tp
          next.set(id, {
            x: parentStart.x + (tp.x - parentStart.x) * eased,
            y: parentStart.y + (tp.y - parentStart.y) * eased,
          })
        }
      }

      setRenderPositions(next)
      if (t < 1) {
        animRef.current = requestAnimationFrame(animate)
      } else {
        stableRef.current = next
        animRef.current = null
      }
    }

    animRef.current = requestAnimationFrame(animate)
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current)
    }
  }, [targetPositions])

  return renderPositions
}

export default function TreeCanvas({
  tree,
  nodes,
  playingNodeId,
  replyingNodeId,
  disabled,
  onPlayNode,
  onReplyNode,
  onPlayBranch,
}: TreeCanvasProps) {
  const positions = useAnimatedPositions(tree, nodes)
  const nodesById = useRef<Map<string, TreeNode>>(new Map())
  nodesById.current = useMemo(() => {
    const map = new Map<string, TreeNode>()
    for (const node of nodes) map.set(node.id, node)
    return map
  }, [nodes])

  const [pan, setPan] = useState<Position>({ x: 0, y: 0 })
  const panRef = useRef<Position>(pan)
  panRef.current = pan

  const [pressingNodeId, setPressingNodeId] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ nodeId: string; x: number; y: number } | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const pointerRef = useRef<PointerState | null>(null)

  const bounds = useMemo(() => {
    let minX = 0
    let minY = 0
    let maxX = 0
    let maxY = 0
    for (const { x, y } of positions.values()) {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
    const padding = 80
    return {
      minX: minX - padding,
      minY: minY - padding,
      maxX: maxX + padding,
      maxY: maxY + padding,
    }
  }, [positions])

  const viewBox = useMemo(
    () => `${bounds.minX - pan.x} ${bounds.minY - pan.y} ${bounds.maxX - bounds.minX} ${bounds.maxY - bounds.minY}`,
    [bounds, pan]
  )

  const edges = useMemo(() => {
    const lines: Array<{ id: string; x1: number; y1: number; x2: number; y2: number }> = []
    for (const node of nodes) {
      if (!node.parentId) continue
      const parent = positions.get(node.parentId)
      const child = positions.get(node.id)
      if (parent && child) {
        lines.push({ id: `${node.parentId}-${node.id}`, x1: parent.x, y1: parent.y, x2: child.x, y2: child.y })
      }
    }
    return lines
  }, [nodes, positions])

  useEffect(() => {
    function handlePointerDown(e: PointerEvent) {
      if (!menuRef.current) return
      if (menuRef.current.contains(e.target as Node)) return
      setMenu(null)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [])

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled || replyingNodeId) return
    e.preventDefault()
    const svg = svgRef.current
    if (!svg) return

    if (menu) setMenu(null)

    try {
      svg.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }

    const el = e.target as Element
    const nodeId = el.getAttribute('data-node-id') ?? null

    const state: PointerState = {
      pointerId: e.pointerId,
      nodeId,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      startTime: performance.now(),
      startPan: { ...panRef.current },
      timer: null,
      hasMoved: false,
      didLongPress: false,
    }

    if (nodeId) {
      setPressingNodeId(nodeId)
      state.timer = setTimeout(() => {
        const current = pointerRef.current
        if (!current || current.pointerId !== state.pointerId || current.hasMoved) return
        current.didLongPress = true
        setMenu({ nodeId, x: current.currentX, y: current.currentY })
        setPressingNodeId(null)
      }, LONG_PRESS_MS)
    }

    pointerRef.current = state
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const state = pointerRef.current
    if (!state || state.pointerId !== e.pointerId) return

    state.currentX = e.clientX
    state.currentY = e.clientY
    const dx = e.clientX - state.startX
    const dy = e.clientY - state.startY
    const distance = Math.hypot(dx, dy)

    if (!state.hasMoved && distance > MOVE_THRESHOLD_PX) {
      state.hasMoved = true
      if (state.timer) {
        clearTimeout(state.timer)
        state.timer = null
      }
      setPressingNodeId(null)
      if (menu) setMenu(null)
    }

    if (state.hasMoved || state.didLongPress) {
      if (state.didLongPress && menu) {
        setMenu(null)
        state.startPan = { ...panRef.current }
        state.startX = e.clientX
        state.startY = e.clientY
        state.didLongPress = false
      }
      setPan({ x: state.startPan.x - dx, y: state.startPan.y - dy })
    }
  }

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const state = pointerRef.current
    if (!state || state.pointerId !== e.pointerId) return

    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId)
    } catch {
      // ignore
    }

    if (state.timer) {
      clearTimeout(state.timer)
      state.timer = null
    }

    const duration = performance.now() - state.startTime
    const distance = Math.hypot(state.currentX - state.startX, state.currentY - state.startY)

    if (!state.didLongPress && !state.hasMoved && distance <= MOVE_THRESHOLD_PX && duration < LONG_PRESS_MS) {
      if (state.nodeId) {
        const node = nodesById.current.get(state.nodeId)
        if (node?.audioBlobKey) onPlayNode(node.id, node.audioBlobKey)
      }
    }

    setPressingNodeId(null)
    pointerRef.current = null
  }

  const handlePointerCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    const state = pointerRef.current
    if (!state || state.pointerId !== e.pointerId) return
    if (state.timer) clearTimeout(state.timer)
    setPressingNodeId(null)
    pointerRef.current = null
  }

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
  }

  const menuNode = menu ? nodesById.current.get(menu.nodeId) : null

  return (
    <div className="tree-canvas">
      <svg
        ref={svgRef}
        viewBox={viewBox}
        className="tree-svg"
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onContextMenu={handleContextMenu}
      >
        {edges.map((edge) => (
          <line key={edge.id} x1={edge.x1} y1={edge.y1} x2={edge.x2} y2={edge.y2} className="tree-edge" />
        ))}
        {nodes.map((node) => {
          const pos = positions.get(node.id)
          if (!pos) return null
          const isRoot = node.id === tree.rootNodeId
          const hasAudio = !!node.audioBlobKey
          const isPlaying = playingNodeId === node.id
          const isPressing = pressingNodeId === node.id
          const fill = isRoot ? 'var(--color-root)' : hasAudio ? 'var(--color-branch)' : 'var(--color-neutral)'

          return (
            <g key={node.id} transform={`translate(${pos.x}, ${pos.y})`} className="tree-node">
              {isPressing && (
                <circle
                  r={NODE_SIZE / 2 + 6}
                  className="node-pressing-ring"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {isPlaying && <circle r={NODE_SIZE / 2 + 6} className="node-playing-ring" />}
              <circle
                r={NODE_SIZE / 2}
                className="node-circle"
                fill={fill}
                data-node-id={node.id}
                style={{ cursor: hasAudio ? 'pointer' : 'default' }}
              />
              {isRoot && (
                <text y={-NODE_SIZE / 2 - 10} className="node-label" textAnchor="middle">
                  root
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {menu && menuNode && (
        <div
          ref={menuRef}
          className="node-menu"
          style={{
            left: menu.x,
            top: menu.y,
          }}
        >
          <button
            className="node-menu-item"
            onClick={() => {
              if (menuNode.audioBlobKey) onPlayNode(menuNode.id, menuNode.audioBlobKey)
              setMenu(null)
            }}
            disabled={!menuNode.audioBlobKey}
          >
            Play
          </button>
          <button
            className="node-menu-item"
            onClick={() => {
              onPlayBranch?.(menuNode.id)
              setMenu(null)
            }}
          >
            Play Branch
          </button>
          <button
            className="node-menu-item"
            onClick={() => {
              onReplyNode(menuNode.id)
              setMenu(null)
            }}
          >
            Reply
          </button>
        </div>
      )}

      {replyingNodeId && <div className="tree-canvas-overlay" />}
    </div>
  )
}
