import { useEffect } from 'react';
import { Routes, Route, Link, useLocation } from 'react-router-dom';
import { Phone } from 'lucide-react';

import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';

import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Projects from './pages/Projects';
import ProjectDetail from './pages/ProjectDetail';
import Plots from './pages/Plots';
import Contact from './pages/Contact';
import AddProject from './pages/AddProject';
import AddPlot from './pages/AddPlot';
import EditProject from './pages/EditProject';
import EditPlot from './pages/EditPlot';
import AdminLeads from './pages/AdminLeads';
import AdminDashboard from './pages/AdminDashboard';
import AdminPlots from './pages/AdminPlots';
import AdminProjects from './pages/AdminProjects';
import AdminAgents from './pages/AdminAgents';
import AdminAgentForm from './pages/AdminAgentForm';
import AdminAgentDetails from './pages/AdminAgentDetails';
import AdminProjectAssignments from './pages/AdminProjectAssignments';
import AdminAgentReports from './pages/AdminAgentReports';
import AdminSiteContent from './pages/AdminSiteContent';
import AdminLayout from './components/AdminLayout';
import AgentLayout from './components/AgentLayout';
import AgentDashboard from './pages/AgentDashboard';
import AgentProjects from './pages/AgentProjects';
import AgentClients from './pages/AgentClients';
import AgentClientDetail from './pages/AgentClientDetail';
import AgentFollowups from './pages/AgentFollowups';
import AgentActivityHistory from './pages/AgentActivityHistory';
import AgentProfile from './pages/AgentProfile';
import MyInquiries from './pages/MyInquiries';
import InquiryDetails from './pages/InquiryDetails';
import PublicAgentFeedback from './pages/PublicAgentFeedback';
import AdminAgentPerformance from './pages/AdminAgentPerformance';
import WebsiteTranslator from './components/WebsiteTranslator';
import PropertyChatbot from './components/PropertyChatbot';

const MANAGERS = ['content_admin', 'sys_admin', 'super_admin'];
const AGENT = ['agent'];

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
  const { isManager, isAgent } = useAuth();
  const canInquire = !isManager && !isAgent;
  const isWorkspaceRoute =
    location.pathname.startsWith('/admin') || location.pathname.startsWith('/agent');
  const isHomeRoute = location.pathname === '/';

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
      {!isWorkspaceRoute && <Navbar />}
      {isWorkspaceRoute ? (
        <Routes>
          <Route path="/admin" element={<ProtectedRoute roles={MANAGERS}><AdminLayout /></ProtectedRoute>}>
            <Route index element={<AdminDashboard />} />
            <Route path="plots" element={<AdminPlots />} />
            <Route path="projects" element={<AdminProjects />} />
            <Route path="leads" element={<AdminLeads />} />
            <Route path="agents" element={<AdminAgents />} />
            <Route path="agents/new" element={<AdminAgentForm />} />
            <Route path="agents/:id" element={<AdminAgentDetails />} />
            <Route path="agents/:id/edit" element={<AdminAgentForm />} />
            <Route path="assignments" element={<AdminProjectAssignments />} />
            <Route path="reports" element={<AdminAgentReports />} />
            <Route path="performance" element={<AdminAgentPerformance />} />
            <Route path="site-content" element={<AdminSiteContent />} />
          </Route>
          <Route path="/agent" element={<ProtectedRoute roles={AGENT}><AgentLayout /></ProtectedRoute>}>
            <Route index element={<AgentDashboard />} />
            <Route path="projects" element={<AgentProjects />} />
            <Route path="clients" element={<AgentClients />} />
            <Route path="clients/:id" element={<AgentClientDetail />} />
            <Route path="followups" element={<AgentFollowups />} />
            <Route path="activities" element={<AgentActivityHistory />} />
            <Route path="profile" element={<AgentProfile />} />
          </Route>
        </Routes>
      ) : (
        <main className="flex-grow-1">
          <div className={isHomeRoute ? '' : 'container py-4'}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/feedback/:token" element={<PublicAgentFeedback />} />
              <Route path="/my-inquiries" element={<ProtectedRoute roles={['customer']}><MyInquiries /></ProtectedRoute>} />
              <Route path="/my-inquiries/:id" element={<ProtectedRoute roles={['customer']}><InquiryDetails /></ProtectedRoute>} />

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
              <Route path="/contact" element={<Contact />} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </div>
        </main>
      )}
      {!isWorkspaceRoute && <Footer />}
      {!isWorkspaceRoute && canInquire && <PropertyChatbot />}
      {!isWorkspaceRoute && (
        <a
          className="rc-float-contact"
          href="tel:+88028833232"
          aria-label="Call RCPDL Sales Office at +88-02-8833232"
        >
          <Phone size={15} aria-hidden="true" />
          <span>Sales Office</span>
        </a>
      )}
    </>
  );
}
