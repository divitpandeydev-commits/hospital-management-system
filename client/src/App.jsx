import AppRoutes from './routes/AppRoutes';

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">HMS</span>
        <span className="tagline">Hospital Management System</span>
      </header>
      <AppRoutes />
    </div>
  );
}
