import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import CustomerFloatingChat from '../chat/CustomerFloatingChat';
import { subscribeToPlatformSettings, DEFAULT_PLATFORM_SETTINGS } from '../../services/platformService';
import { MaintenanceLockScreen, PlatformAnnouncementOverlay } from '../ui/PlatformBroadcastOverlay';

export default function CustomerLayout() {
    const [platformSettings, setPlatformSettings] = useState(DEFAULT_PLATFORM_SETTINGS);

    useEffect(() => {
        return subscribeToPlatformSettings(setPlatformSettings);
    }, []);

    if (platformSettings.maintenanceMode) {
        return <MaintenanceLockScreen settings={platformSettings} />;
    }

    return (
        <div className="min-h-screen bg-gradient-to-b from-primary-light/30 to-white">
            <PlatformAnnouncementOverlay settings={platformSettings} audience="customer" />
            <main className="max-w-lg mx-auto pb-24">
                <Outlet />
            </main>
            {/* Persistent Customer Floating Chat CTA in Bottom Right */}
            <CustomerFloatingChat />
        </div>
    );
}
