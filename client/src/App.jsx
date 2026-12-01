import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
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
    </>
  );
}