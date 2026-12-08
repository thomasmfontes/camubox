import { useState, useEffect } from 'react';

import Sidebar from './Sidebar';
import Topbar from './Topbar';
import DetectiveBanner from './DetectiveBanner';
import './MainLayout.css';

const MainLayout = ({ children, user, onLogout, onStopImpersonate }) => {
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
        try {
            return localStorage.getItem('camubox_sidebar_collapsed') === 'true';
        } catch {
            return false;
        }
    });

    const handleMenuToggle = () => {
        if (window.innerWidth <= 768) {
            setIsMobileMenuOpen(prev => !prev);
        } else {
            setIsSidebarCollapsed(prev => {
                const next = !prev;
                try {
                    localStorage.setItem('camubox_sidebar_collapsed', String(next));
                } catch (e) {
                    console.warn('[MainLayout] Could not persist sidebar state:', e);
                }
                return next;
            });
        }
    };

    // Reliable Scroll Lock for Mobile (HTML + Body)
    useEffect(() => {
        const html = document.documentElement;

        if (isMobileMenuOpen) {
            html.classList.add('no-scroll');
        } else {
            html.classList.remove('no-scroll');
        }

        return () => {
            html.classList.remove('no-scroll');
        };
    }, [isMobileMenuOpen]);

    return (
        <div className={`main-layout ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
            <Sidebar 
                user={user}
                role={user?.isAdmin ? 'admin' : 'user'} 
                onLogout={onLogout} 
                isOpen={isMobileMenuOpen} 
                onClose={() => setIsMobileMenuOpen(false)} 
                isCollapsed={isSidebarCollapsed}
            />
            
            <div 
                className={`mobile-overlay ${isMobileMenuOpen ? 'visible' : ''}`} 
                onClick={() => setIsMobileMenuOpen(false)}
            ></div>

            <div className={`content-area ${isSidebarCollapsed ? 'sidebar-collapsed' : ''} ${isMobileMenuOpen ? 'background-locked' : ''}`}>
                <Topbar 
                    user={user} 
                    onMenuToggle={handleMenuToggle} 
                    isCollapsed={isSidebarCollapsed}
                    isMobileMenuOpen={isMobileMenuOpen}
                />
                <main className="page-content">
                    {children}
                </main>
            </div>

            {user?.isImpersonating && (
                <DetectiveBanner 
                    user={user} 
                    onStopImpersonate={onStopImpersonate} 
                />
            )}
        </div>
    );
};

export default MainLayout;
