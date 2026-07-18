import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getTree, getNodesByTree } from '../lib/store.ts'
import * as audioEngine from '../lib/audioEngine.ts'
import type { Tree, TreeNode } from '../lib/store.ts'
import TreeCanvas from '../components/TreeCanvas.tsx'

export default function TreeDetail() {
  const { treeId } = useParams<{ treeId: string }>()
  const navigate = useNavigate()

  const [tree, setTree] = useState<Tree | null>(null)
  const [nodes, setNodes] = useState<TreeNode[]>([])
  const [playingNodeId, setPlayingNodeId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!treeId) return
    const id = treeId
    let mounted = true
    async function load() {
      const loadedTree = await getTree(id)
      const loadedNodes = await getNodesByTree(id)
      if (!mounted) return
      if (!loadedTree) {
        setLoading(false)
        return
      }
      setTree(loadedTree)
      setNodes(loadedNodes)
      setLoading(false)
    }
    void load()
    return () => { mounted = false }
  }, [treeId])

  const handlePlayNode = useCallback(async (_nodeId: string, blobKey: string) => {
    setPlayingNodeId(_nodeId)
    try {
      await audioEngine.play(blobKey)
    } catch (e) {
      console.error('Playback failed', e)
    } finally {
      setPlayingNodeId((prev) => (prev === _nodeId ? null : prev))
    }
  }, [])

  if (loading) {
    return (
      <div className="page">
        <p className="status">Loading tree…</p>
      </div>
    )
  }

  if (!tree) {
    return (
      <div className="page">
        <h1>Tree not found</h1>
        <button className="primary" onClick={() => navigate('/')}>Back home</button>
      </div>
    )
  }

  return (
    <div className="page tree-detail">
      <header className="tree-detail-header">
        <button className="back-link" onClick={() => navigate('/')}>&larr; Back</button>
        <h1>{tree.title}</h1>
        {tree.description ? <p className="tree-description">{tree.description}</p> : null}
      </header>

      <p className="status">Tap the root node to play the opening note.</p>

      <TreeCanvas
        tree={tree}
        nodes={nodes}
        playingNodeId={playingNodeId}
        onPlayNode={handlePlayNode}
      />
    </div>
  )
}
