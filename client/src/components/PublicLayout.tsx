import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'
import Footer from './Footer'
import DecemberOfferBar from './DecemberOfferBar'

export default function PublicLayout() {
  return (
    <div className="flex flex-col min-h-screen font-barlow">
      <DecemberOfferBar />
      <Navbar />
      <main className="flex-grow">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
