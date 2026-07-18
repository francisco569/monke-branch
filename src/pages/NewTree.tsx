import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRecorder } from '../lib/useRecorder.ts'
import { createTree, saveAudioBlob, updateNode, getNode } from '../lib/store.ts'

function formatElapsed(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export default function NewTree() {
  const navigate = useNavigate()
  const { isRecording, elapsedSeconds, error, start, stop, cancel } = useRecorder()

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [rootBlob, setRootBlob] = useState<Blob | null>(null)
  const [saving, setSaving] = useState(false)

  const handleStartRecording = useCallback(async () => {
    setRootBlob(null)
    await start()
  }, [start])

  const handleStopRecording = useCallback(async () => {
    try {
      const blob = await stop()
      if (blob.size > 0) setRootBlob(blob)
    } catch (e) {
      console.error('Failed to stop recording', e)
    }
  }, [stop])

  const handleCancelRecording = useCallback(() => {
    cancel()
    setRootBlob(null)
  }, [cancel])

  const canSubmit = title.trim().length > 0 && rootBlob !== null && !saving

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault()
      if (!canSubmit || !rootBlob) return
      setSaving(true)
      try {
        const tree = await createTree(title.trim(), description.trim() || undefined)
        const blobKey = crypto.randomUUID()
        await saveAudioBlob(blobKey, rootBlob)
        const root = await getNode(tree.rootNodeId)
        if (root) {
          root.audioBlobKey = blobKey
          await updateNode(root)
        }
        navigate(`/trees/${tree.id}`)
      } catch (err) {
        console.error('Failed to create tree', err)
      } finally {
        setSaving(false)
      }
    },
    [canSubmit, rootBlob, title, description, navigate]
  )

  return (
    <div className="page new-tree">
      <h1>New Tree</h1>

      <form className="new-tree-form" onSubmit={handleSubmit}>
        <label className="field">
          <span className="field-label">Title *</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What is this conversation about?"
            required
          />
        </label>

        <label className="field">
          <span className="field-label">Description</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional context"
            rows={3}
          />
        </label>

        <div className="card recorder-card">
          <span className="field-label">Root voice note *</span>
          <p className="status">
            {rootBlob ? 'Recording saved.' : 'Record the opening note for this tree.'}
          </p>

          {isRecording ? (
            <div className="recording-row">
              <span className="recording-timer">{formatElapsed(elapsedSeconds)}</span>
              <button type="button" className="primary" onClick={handleStopRecording}>
                Stop & keep
              </button>
              <button type="button" className="stop" onClick={handleCancelRecording}>
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="record"
              onClick={handleStartRecording}
              disabled={saving}
            >
              {rootBlob ? 'Re-record root' : 'Record root'}
            </button>
          )}

          {error && <p className="error">{error}</p>}
        </div>

        <button type="submit" className="primary submit-button" disabled={!canSubmit}>
          {saving ? 'Planting…' : 'Plant tree'}
        </button>
      </form>
    </div>
  )
}
