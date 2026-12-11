import React from 'react'
import ReactDOM from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import App from './App'
import { googleClientId } from './config/site'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { FontProvider } from './context/FontContext'
import { ProgramsProvider } from './context/ProgramsContext'
import './index.css'

const app = (
  <ThemeProvider>
    <FontProvider>
      <AuthProvider>
        <ProgramsProvider>
          <App />
        </ProgramsProvider>
      </AuthProvider>
    </FontProvider>
  </ThemeProvider>
)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {googleClientId ? <GoogleOAuthProvider clientId={googleClientId}>{app}</GoogleOAuthProvider> : app}
  </React.StrictMode>,
)
