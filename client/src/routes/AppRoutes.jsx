import { Routes, Route, Navigate } from 'react-router-dom';
import Home from '../pages/Home';

// Route map grows phase by phase (auth Day 7, dashboards Phase 6).
export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
