import { Link } from 'react-router-dom'

export default function Home() {
  return (
    <div className="page">
      <h1>Monke Branch</h1>
      <p>Voice conversations as trees.</p>
      <div className="card">
        <Link to="/trees/new">Start a new tree</Link>
      </div>
      <div className="card">
        <Link to="/audio-test">Dev audio test</Link>
      </div>
    </div>
  )
}
