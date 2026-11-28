import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Breadth from './pages/Breadth'
import Flow from './pages/Flow'
import Replay from './pages/Replay'
import Sources from './pages/Sources'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/breadth" element={<Breadth />} />
          <Route path="/flow" element={<Flow />} />
          <Route path="/replay" element={<Replay />} />
          <Route path="/sources" element={<Sources />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
