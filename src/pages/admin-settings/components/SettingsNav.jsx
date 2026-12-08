import React from 'react';
import { DollarSign, Tag, Users, Shield, FileText, ChevronRight } from 'lucide-react';

export const SETTINGS_TABS = [
    {
        id: 'pricing',
        label: 'Valores e Taxas',
        icon: DollarSign
    },
    {
        id: 'coupons',
        label: 'Cupons Promocionais',
        icon: Tag
    },
    {
        id: 'leagues',
        label: 'Ligas Acadêmicas',
        icon: Users
    },
    {
        id: 'team',
        label: 'Equipe Administrativa',
        icon: Shield
    },
    {
        id: 'contract',
        label: 'Contrato Digital',
        icon: FileText
    }
];

export const SettingsNav = ({ activeTab, onSelectTab, counts = {} }) => {
    return (
        <aside className="settings-secondary-nav" aria-label="Navegação das Configurações">
            <div className="settings-nav-header">
                <span className="settings-nav-section-title">Categorias</span>
            </div>
            <ul className="settings-nav-list" role="tablist">
                {SETTINGS_TABS.map((tab) => {
                    const IconComponent = tab.icon;
                    const isActive = activeTab === tab.id;
                    const countBadge = counts[tab.id];

                    return (
                        <li key={tab.id} role="presentation">
                            <button
                                type="button"
                                role="tab"
                                id={`tab-${tab.id}`}
                                aria-selected={isActive}
                                aria-controls={`panel-${tab.id}`}
                                className={`settings-nav-item ${isActive ? 'active' : ''}`}
                                onClick={() => onSelectTab(tab.id)}
                            >
                                <span className="settings-nav-icon-wrap" aria-hidden="true">
                                    <IconComponent size={18} />
                                </span>
                                <span className="settings-nav-label">{tab.label}</span>
                                {countBadge !== undefined && countBadge !== null && (
                                    <span className="settings-nav-badge" aria-label={`${countBadge} itens`}>
                                        {countBadge}
                                    </span>
                                )}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </aside>
    );
};

export const MobileSettingsHub = ({ onSelectTab, counts = {} }) => {
    return (
        <div className="mobile-settings-hub" aria-label="Central de Configurações">
            <div className="mobile-hub-intro">
                <p className="mobile-hub-text">Selecione uma categoria para gerenciar:</p>
            </div>
            <div className="mobile-hub-grid">
                {SETTINGS_TABS.map((tab) => {
                    const IconComponent = tab.icon;
                    const countBadge = counts[tab.id];

                    return (
                        <button
                            key={tab.id}
                            type="button"
                            className="mobile-hub-card"
                            onClick={() => onSelectTab(tab.id)}
                        >
                            <span className="mobile-hub-icon-wrap" aria-hidden="true">
                                <IconComponent size={22} />
                            </span>
                            <div className="mobile-hub-content">
                                <div className="mobile-hub-title-row">
                                    <span className="mobile-hub-title">{tab.label}</span>
                                    {countBadge !== undefined && countBadge !== null && (
                                        <span className="mobile-hub-badge">{countBadge}</span>
                                    )}
                                </div>
                            </div>
                            <span className="mobile-hub-arrow" aria-hidden="true">
                                <ChevronRight size={18} />
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
