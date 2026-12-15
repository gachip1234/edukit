import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './video.css'
import VideoTool from './VideoTool.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VideoTool />
  </StrictMode>,
)
