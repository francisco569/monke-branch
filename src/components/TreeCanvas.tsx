import { useMemo } from 'react'
import type { Tree, TreeNode } from '../lib/store.ts'

interface TreeCanvasProps {
  tree: Tree
  nodes: TreeNode[]
  playingNodeId?: string | null
  onPlayNode?: (nodeId: string, blobKey: string) => void
}

interface Position {
  x: number
  y: number
}

const NODE_SIZE = 44
const LEVEL_HEIGHT = 90
const HORIZONTAL_GAP = 24

function layoutTree(rootId: string, nodes: TreeNode[]): Map<string, Position> {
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

  function placeNode(nodeId: string, x: number, y: number): number {
    positions.set(nodeId, { x, y })
    const children = childrenMap.get(nodeId) ?? []
    if (children.length === 0) return NODE_SIZE

    const totalWidth = subtreeWidth(nodeId)
    let currentX = x - totalWidth / 2 + NODE_SIZE / 2 + HORIZONTAL_GAP / 2

    for (const child of children) {
      const childWidth = subtreeWidth(child.id)
      const childX = currentX + childWidth / 2 - NODE_SIZE / 2 - HORIZONTAL_GAP / 2
      placeNode(child.id, childX, y + LEVEL_HEIGHT)
      currentX += childWidth
    }
    return totalWidth
  }

  placeNode(rootId, 0, 0)
  return positions
}

export default function TreeCanvas({ tree, nodes, playingNodeId, onPlayNode }: TreeCanvasProps) {
  const { positions, minX, minY, maxX, maxY } = useMemo(() => {
    const pos = layoutTree(tree.rootNodeId, nodes)
    let minX = 0
    let minY = 0
    let maxX = 0
    let maxY = 0
    for (const { x, y } of pos.values()) {
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
    const padding = 60
    return {
      positions: pos,
      minX: minX - padding,
      minY: minY - padding,
      maxX: maxX + padding,
      maxY: maxY + padding,
    }
  }, [tree.rootNodeId, nodes])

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

  const viewBox = `${minX} ${minY} ${maxX - minX} ${maxY - minY}`

  return (
    <div className="tree-canvas">
      <svg viewBox={viewBox} className="tree-svg" preserveAspectRatio="xMidYMid meet">
        {edges.map((edge) => (
          <line
            key={edge.id}
            x1={edge.x1}
            y1={edge.y1}
            x2={edge.x2}
            y2={edge.y2}
            className="tree-edge"
          />
        ))}
        {nodes.map((node) => {
          const pos = positions.get(node.id)
          if (!pos) return null
          const isRoot = node.id === tree.rootNodeId
          const hasAudio = !!node.audioBlobKey
          const isPlaying = playingNodeId === node.id
          const fill = isRoot ? 'var(--color-root)' : hasAudio ? 'var(--color-branch)' : 'var(--color-neutral)'
          return (
            <g key={node.id} transform={`translate(${pos.x}, ${pos.y})`} className="tree-node">
              {isPlaying && (
                <circle r={NODE_SIZE / 2 + 6} className="node-playing-ring" />
              )}
              <circle
                r={NODE_SIZE / 2}
                className="node-circle"
                fill={fill}
                onClick={() => {
                  if (node.audioBlobKey && onPlayNode) onPlayNode(node.id, node.audioBlobKey)
                }}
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
    </div>
  )
}
