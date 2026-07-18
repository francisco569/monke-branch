import { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Home from './pages/Home.tsx'
import NewTree from './pages/NewTree.tsx'
import TreeDetail from './pages/TreeDetail.tsx'

const AudioTest = lazy(() => import('./pages/AudioTest.tsx'))
const isDev = import.meta.env.DEV

export default function App() {
  return (
    <BrowserRouter>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/trees/new" element={<NewTree />} />
          <Route path="/trees/:treeId" element={<TreeDetail />} />
          {isDev && (
            <Route
              path="/audio-test"
              element={
                <Suspense fallback={<p className="status">Loading dev route…</p>}>
                  <AudioTest />
                </Suspense>
              }
            />
          )}
        </Routes>
      </main>
    </BrowserRouter>
  )
}
