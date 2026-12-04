import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
<<<<<<< HEAD
import Footer from './components/Footer';
=======
>>>>>>> e13bed1b47cf663acfd1e8c8032666a0e2404e34
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Projects from './pages/Projects';
import ProjectDetail from './pages/ProjectDetail';
import Plots from './pages/Plots';
import AddProject from './pages/AddProject';
import AddPlot from './pages/AddPlot';

const MANAGERS = ['content_admin', 'sys_admin'];

export default function App() {
  return (
    <>
      <Navbar />
      <div className="container my-4">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/projects" element={<Projects />} />
<<<<<<< HEAD
          <Route
            path="/projects/add"
            element={<ProtectedRoute roles={MANAGERS}><AddProject /></ProtectedRoute>}
          />
          <Route path="/projects/:slug" element={<ProjectDetail />} />
          <Route
            path="/projects/:slug/add-plot"
            element={<ProtectedRoute roles={MANAGERS}><AddPlot /></ProtectedRoute>}
          />
          <Route path="/plots" element={<Plots />} />
        </Routes>
      </div>
      <Footer />
=======
          <Route path="/projects/add" element={
            <ProtectedRoute roles={MANAGERS}><AddProject /></ProtectedRoute>} />
          <Route path="/projects/:slug" element={<ProjectDetail />} />
          <Route path="/projects/:slug/add-plot" element={
            <ProtectedRoute roles={MANAGERS}><AddPlot /></ProtectedRoute>} />
          <Route path="/plots" element={<Plots />} />
        </Routes>
      </div>
>>>>>>> e13bed1b47cf663acfd1e8c8032666a0e2404e34
    </>
  );
}