import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getTree, getNodesByTree, saveAudioBlob, addNode } from '../lib/store.ts'
import { useRecorder } from '../lib/useRecorder.ts'
import * as audioEngine from '../lib/audioEngine.ts'
import type { Tree, TreeNode } from '../lib/store.ts'
import TreeCanvas from '../components/TreeCanvas.tsx'

function formatElapsed(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export default function TreeDetail() {
  const { treeId } = useParams<{ treeId: string }>()
  const navigate = useNavigate()

  const [tree, setTree] = useState<Tree | null>(null)
  const [nodes, setNodes] = useState<TreeNode[]>([])
  const [playingNodeId, setPlayingNodeId] = useState<string | null>(null)
  const [replyTarget, setReplyTarget] = useState<TreeNode | null>(null)
  const [replySaving, setReplySaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const { isRecording, elapsedSeconds, error, start, stop, cancel } = useRecorder()

  const loadTree = useCallback(async (id: string) => {
    const loadedTree = await getTree(id)
    const loadedNodes = await getNodesByTree(id)
    if (!loadedTree) {
      setLoading(false)
      return
    }
    setTree(loadedTree)
    setNodes(loadedNodes)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!treeId) return
    const id = treeId
    let mounted = true
    async function init() {
      await loadTree(id)
      if (!mounted) return
    }
    void init()
    return () => { mounted = false }
  }, [treeId, loadTree])

  const handlePlayNode = useCallback(async (nodeId: string, blobKey: string) => {
    if (playingNodeId === nodeId) {
      await audioEngine.stop()
      setPlayingNodeId(null)
      return
    }
    setPlayingNodeId(nodeId)
    try {
      await audioEngine.play(blobKey)
    } catch (e) {
      console.error('Playback failed', e)
    } finally {
      setPlayingNodeId((prev) => (prev === nodeId ? null : prev))
    }
  }, [playingNodeId])

  const handlePlayBranch = useCallback((nodeId: string) => {
    // eslint-disable-next-line no-console
    console.log('Play Branch coming in next PR', nodeId)
  }, [])

  const handleReplyNode = useCallback(
    (nodeId: string) => {
      const target = nodes.find((n) => n.id === nodeId)
      if (!target) return
      setReplyTarget(target)
      void start()
    },
    [nodes, start]
  )

  const handleCancelReply = useCallback(() => {
    cancel()
    setReplyTarget(null)
    setReplySaving(false)
  }, [cancel])

  const handleSubmitReply = useCallback(async () => {
    if (!replyTarget || !treeId) return
    setReplySaving(true)
    try {
      const blob = await stop()
      if (blob.size === 0) return
      const blobKey = crypto.randomUUID()
      await saveAudioBlob(blobKey, blob)
      await addNode(treeId, replyTarget.id, blobKey)
      await loadTree(treeId)
      setReplyTarget(null)
    } catch (err) {
      console.error('Failed to save reply', err)
    } finally {
      setReplySaving(false)
    }
  }, [replyTarget, treeId, stop, loadTree])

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

      <p className="status">
        {replyTarget
          ? 'Recording a reply. Cancel or Submit when done.'
          : 'Tap a node to play. Long-press for options.'}
      </p>

      <TreeCanvas
        tree={tree}
        nodes={nodes}
        playingNodeId={playingNodeId}
        replyingNodeId={replyTarget?.id}
        onPlayNode={handlePlayNode}
        onPlayBranch={handlePlayBranch}
        onReplyNode={handleReplyNode}
      />

      {replyTarget && (
        <div className="reply-overlay">
          <div className="reply-card">
            <span className="recording-timer">{formatElapsed(elapsedSeconds)}</span>
            <div className="reply-actions">
              <button className="stop" onClick={handleCancelReply} disabled={replySaving}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={handleSubmitReply}
                disabled={!isRecording || replySaving}
              >
                {replySaving ? 'Saving…' : 'Submit'}
              </button>
            </div>
            {error && <p className="error">{error}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
