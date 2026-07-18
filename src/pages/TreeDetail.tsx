import { useParams } from 'react-router-dom'

export default function TreeDetail() {
  const { treeId } = useParams<{ treeId: string }>()
  return (
    <div className="page">
      <h1>Tree Detail</h1>
      <p>Tree ID: {treeId}</p>
      <p>Placeholder for the tree visualization.</p>
    </div>
  )
}
