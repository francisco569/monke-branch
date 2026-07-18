import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import Home from './pages/Home.tsx'
import NewTree from './pages/NewTree.tsx'
import TreeDetail from './pages/TreeDetail.tsx'
import AudioTest from './pages/AudioTest.tsx'

export default function App() {
  return (
    <BrowserRouter>
      <nav className="app-nav">
        <Link to="/">Home</Link>
        <Link to="/trees/new">New Tree</Link>
        <Link to="/audio-test">Audio Test</Link>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/trees/new" element={<NewTree />} />
          <Route path="/trees/:treeId" element={<TreeDetail />} />
          <Route path="/audio-test" element={<AudioTest />} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}
