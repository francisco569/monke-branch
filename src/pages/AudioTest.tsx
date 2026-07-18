import { useState, useEffect, useCallback } from 'react'
import { useRecorder } from '../lib/useRecorder.ts'
import * as audioEngine from '../lib/audioEngine.ts'
import { createTree, getTree, getNode, addNode, saveAudioBlob } from '../lib/store.ts'
import type { TreeNode } from '../lib/store.ts'

const TEST_TREE_KEY = 'monke-branch-audio-test-tree'
const TEST_SLOTS_KEY = 'monke-branch-audio-test-slots'

interface NoteItem {
  nodeId: string
  blobKey: string
  createdAt: number
}

export default function AudioTest() {
  const { isRecording, elapsedSeconds, error, start, stop, cancel } = useRecorder()
  const [notes, setNotes] = useState<(NoteItem | null)[]>([null, null, null])
  const [recordingSlot, setRecordingSlot] = useState<number | null>(null)
  const [playingKey, setPlayingKey] = useState<string | null>(null)
  const [seqIndex, setSeqIndex] = useState<number | null>(null)

  useEffect(() => {
    async function load() {
      const treeId = localStorage.getItem(TEST_TREE_KEY)
      const slotsJson = localStorage.getItem(TEST_SLOTS_KEY)
      if (!treeId || !slotsJson) return

      const tree = await getTree(treeId)
      if (!tree) {
        localStorage.removeItem(TEST_TREE_KEY)
        localStorage.removeItem(TEST_SLOTS_KEY)
        return
      }

      const slotIds: string[] = JSON.parse(slotsJson)
      const loaded = await Promise.all(
        slotIds.map(async (nodeId, index) => {
          if (!nodeId) return { index, item: null as NoteItem | null }
          const node = await getNode(nodeId)
          if (!node || !node.audioBlobKey) return { index, item: null as NoteItem | null }
          return {
            index,
            item: {
              nodeId: node.id,
              blobKey: node.audioBlobKey,
              createdAt: node.createdAt,
            } as NoteItem,
          }
        })
      )

      setNotes((prev) => {
        const next = [...prev]
        loaded.forEach(({ index, item }) => {
          next[index] = item
        })
        return next
      })
    }
    void load()
  }, [])

  const saveNote = useCallback(async (slotIndex: number, blob: Blob) => {
    let treeId = localStorage.getItem(TEST_TREE_KEY)
    if (!treeId) {
      const tree = await createTree('Audio Test', 'Dev audio test notes')
      treeId = tree.id
      localStorage.setItem(TEST_TREE_KEY, treeId)
    }

    const tree = await getTree(treeId)
    if (!tree) return

    const blobKey = crypto.randomUUID()
    await saveAudioBlob(blobKey, blob)
    const node: TreeNode = await addNode(treeId, tree.rootNodeId, blobKey)

    const slots = JSON.parse(localStorage.getItem(TEST_SLOTS_KEY) || '[]') as string[]
    while (slots.length <= slotIndex) slots.push('')
    slots[slotIndex] = node.id
    localStorage.setItem(TEST_SLOTS_KEY, JSON.stringify(slots))

    setNotes((prev) => {
      const next = [...prev]
      next[slotIndex] = { nodeId: node.id, blobKey, createdAt: node.createdAt }
      return next
    })
  }, [])

  const handleRecord = useCallback(
    async (slot: number) => {
      const ok = await start()
      if (ok) setRecordingSlot(slot)
    },
    [start]
  )

  const handleStopRecording = useCallback(async () => {
    const slot = recordingSlot
    setRecordingSlot(null)
    try {
      const blob = await stop()
      if (slot !== null && blob.size > 0) {
        await saveNote(slot, blob)
      }
    } catch (e) {
      console.error('Failed to save recording', e)
    }
  }, [recordingSlot, stop, saveNote])

  const handleCancelRecording = useCallback(() => {
    setRecordingSlot(null)
    cancel()
  }, [cancel])

  const handlePlay = useCallback(async (blobKey: string) => {
    setPlayingKey(blobKey)
    try {
      await audioEngine.play(blobKey)
    } catch (e) {
      console.error('Playback failed', e)
    } finally {
      setPlayingKey((prev) => (prev === blobKey ? null : prev))
    }
  }, [])

  const handlePlaySequence = useCallback(async () => {
    const blobKeys = notes.filter((n): n is NoteItem => n !== null).map((n) => n.blobKey)
    if (blobKeys.length === 0) return
    setSeqIndex(0)
    await audioEngine.playSequence(blobKeys, {
      onNoteStart: (i) => setSeqIndex(i),
      onDone: () => setSeqIndex(null),
      onStop: () => setSeqIndex(null),
    })
  }, [notes])

  const handleStop = useCallback(async () => {
    await audioEngine.stop()
    setSeqIndex(null)
    setPlayingKey(null)
  }, [])

  const filledCount = notes.filter(Boolean).length

  return (
    <div className="page">
      <h1>Audio Test</h1>
      <p className="status">Record three short notes, reload the page, then play them back.</p>

      {seqIndex !== null && (
        <div className="sequence-info">
          {seqIndex + 1} of {filledCount}
        </div>
      )}

      <div className="card">
        <div className="note-list">
          {notes.map((note, index) => (
            <div key={index} className="note">
              <div className="note-info">
                <span className="note-title">Note {index + 1}</span>
                <span className="status">{note ? 'Saved' : 'Empty'}</span>
              </div>
              <div>
                {isRecording && recordingSlot === index ? (
                  <div className="recording-row">
                    <span className="recording-timer">{elapsedSeconds}s</span>
                    <button className="primary" onClick={handleStopRecording}>
                      Stop
                    </button>
                    <button className="stop" onClick={handleCancelRecording}>
                      Cancel
                    </button>
                  </div>
                ) : note ? (
                  <div className="recording-row">
                    <button
                      className="primary"
                      onClick={() => handlePlay(note.blobKey)}
                      disabled={playingKey === note.blobKey}
                    >
                      {playingKey === note.blobKey ? 'Playing…' : 'Play'}
                    </button>
                  </div>
                ) : (
                  <button
                    className="record"
                    onClick={() => handleRecord(index)}
                    disabled={isRecording}
                  >
                    Record
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {error && <p className="error">{error}</p>}
      </div>

      <div className="card">
        {seqIndex !== null ? (
          <button className="stop" onClick={handleStop}>
            Stop Sequence
          </button>
        ) : (
          <button
            className="primary"
            onClick={handlePlaySequence}
            disabled={filledCount === 0 || isRecording}
          >
            Play all {filledCount > 0 ? `(${filledCount})` : ''}
          </button>
        )}
      </div>
    </div>
  )
}
