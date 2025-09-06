import { BrowserRouter as Router, Routes, Route } from "react-router";
import { AuthProvider } from "@getmocha/users-service/react";
import HomePage from "@/react-app/pages/Home";
import AuthCallbackPage from "@/react-app/pages/AuthCallback";
import ChatPage from "@/react-app/pages/Chat";
import ConversationsPage from "@/react-app/pages/Conversations";

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/conversations" element={<ConversationsPage />} />
          <Route path="/chat/:conversationId" element={<ChatPage />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}
