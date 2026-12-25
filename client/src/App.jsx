import { useEffect } from 'react';
import { Routes, Route, Link, useLocation } from 'react-router-dom';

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
import EditProject from './pages/EditProject';
import EditPlot from './pages/EditPlot';
import AdminLeads from './pages/AdminLeads';
import AdminDashboard from './pages/AdminDashboard';
import AdminPlots from './pages/AdminPlots';
import AdminProjects from './pages/AdminProjects';
import AdminLayout from './components/AdminLayout';
import WebsiteTranslator from './components/WebsiteTranslator';

const MANAGERS = ['content_admin', 'sys_admin'];
const STAFF = ['sales', 'content_admin', 'sys_admin'];

function NotFound() {
  return (
    <div className="container py-5 text-center">
      <h2>Page not found</h2>
      <p className="text-muted">The page you are looking for does not exist.</p>
      <Link to="/" className="btn btn-primary">Back to Home</Link>
    </div>
  );
}

export default function App() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    if (!location.hash) return;
    const targetId = location.hash.slice(1);
    const frame = requestAnimationFrame(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);

  return (
    <>
      <WebsiteTranslator />
      {!isAdminRoute && <Navbar />}
      {isAdminRoute ? (
        <Routes>
          <Route path="/admin" element={<ProtectedRoute roles={MANAGERS}><AdminLayout /></ProtectedRoute>}>
            <Route index element={<AdminDashboard />} />
            <Route path="plots" element={<AdminPlots />} />
            <Route path="projects" element={<AdminProjects />} />
            <Route path="leads" element={<AdminLeads />} />
          </Route>
        </Routes>
      ) : <main className="flex-grow-1">
        <div className="container py-4">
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
            path="/projects/:slug/edit"
            element={<ProtectedRoute roles={MANAGERS}><EditProject /></ProtectedRoute>}
          />
          <Route
            path="/projects/:slug/add-plot"
            element={<ProtectedRoute roles={MANAGERS}><AddPlot /></ProtectedRoute>}
          />
          <Route
            path="/projects/:slug/plots/:plotId/edit"
            element={<ProtectedRoute roles={MANAGERS}><EditPlot /></ProtectedRoute>}
          />

          <Route path="/plots" element={<Plots />} />

          <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </main>}
      {!isAdminRoute && <Footer />}
    </>
  );
}
