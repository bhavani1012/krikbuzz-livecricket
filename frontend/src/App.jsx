import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AuthLayout } from './layouts/AuthLayout';
import { MainLayout } from './layouts/MainLayout';
import AdminDashboard from './pages/AdminDashboard';
import AskTheMatch from './pages/AskTheMatch';
import FanChat from './pages/FanChat';
import Home from './pages/Home';
import Leaderboard from './pages/Leaderboard';
import Login from './pages/Login';
import MatchDetails from './pages/MatchDetails';
import MatchHistory from './pages/MatchHistory';
import Predictions from './pages/Predictions';
import Profile from './pages/Profile';
import Signup from './pages/Signup';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<MainLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/matches/:id" element={<MatchDetails />} />
            <Route path="/history" element={<MatchHistory />} />
            <Route path="/history/:historyId" element={<MatchHistory />} />
            <Route path="/predictions" element={<Predictions />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/chat" element={<FanChat />} />
            <Route path="/ask" element={<AskTheMatch />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/admin" element={<AdminDashboard />} />
          </Route>

          <Route element={<AuthLayout />}>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
