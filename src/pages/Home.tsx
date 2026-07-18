import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Tree } from '../lib/store.ts'
import { listTrees } from '../lib/store.ts'

export default function Home() {
  const [trees, setTrees] = useState<Tree[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    let mounted = true
    listTrees().then((result) => {
      if (mounted) {
        setTrees(result)
        setLoading(false)
      }
    })
    return () => { mounted = false }
  }, [])

  return (
    <div className="home">
      <header className="home-header">
        <h1>
          <span className="brand-crown" aria-hidden="true">
            &#9670;
          </span>
          Monke Branch
        </h1>
        <p>Voice conversations as trees.</p>
      </header>

      <main className="home-main">
        {loading ? (
          <p className="status">Loading…</p>
        ) : trees.length === 0 ? (
          <div className="empty-state">
            <div className="empty-illustration" aria-hidden="true" />
            <p>No trees yet.</p>
            <p className="status">Plant your first Monke tree to get started.</p>
          </div>
        ) : (
          <ul className="tree-list">
            {trees.map((tree) => (
              <li key={tree.id}>
                <button
                  className="tree-card"
                  onClick={() => navigate(`/trees/${tree.id}`)}
                >
                  <span className="tree-card-title">{tree.title}</span>
                  {tree.description ? (
                    <span className="tree-card-description">{tree.description}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </main>

      <button
        className="fab"
        onClick={() => navigate('/trees/new')}
        aria-label="New tree"
      >
        + New Tree
      </button>
    </div>
  )
}
