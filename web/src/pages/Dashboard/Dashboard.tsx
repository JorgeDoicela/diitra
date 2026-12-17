import React, { useMemo } from 'react';
import { useAuth } from '../../api/AuthContext';
import { AdminDashboard } from './Roles/AdminDashboard';
import { DocenteDashboard } from './Roles/DocenteDashboard';
import { EstudianteDashboard } from './Roles/EstudianteDashboard';
import { RevisorDashboard } from './Roles/RevisorDashboard';
import { FullscreenLoader } from '../../components/Common/FullscreenLoader';
import { PageContainer } from '../../components/Common/PageContainer';

const Dashboard: React.FC = () => {
    const { isAdminView, isDocente, isEstudiante, isRevisor, isLoading } = useAuth();

    const roleDashboard = useMemo(() => {
        if (isLoading) return null;
        
        if (isAdminView) return <AdminDashboard />;
        if (isDocente) return <DocenteDashboard />;
        if (isEstudiante) return <EstudianteDashboard />;
        if (isRevisor) return <RevisorDashboard />;
        
        return <DocenteDashboard />; // Global Fallback
    }, [isAdminView, isDocente, isEstudiante, isRevisor, isLoading]);

    if (isLoading) {
        return <FullscreenLoader message="Cargando panel de control..." />;
    }

    return (
        <PageContainer className="transition-colors duration-300">
            {roleDashboard}
        </PageContainer>
    );
};

export default Dashboard;
