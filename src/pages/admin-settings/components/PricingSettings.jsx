import React, { useState } from 'react';
import { Save, ToggleLeft, ToggleRight, RotateCcw } from 'lucide-react';

export const PricingSettings = ({ config, onSave, isSaving }) => {
    // Local copy to allow editing and dirty state detection
    const [localConfig, setLocalConfig] = useState(config);
    const [prevConfig, setPrevConfig] = useState(config);
    const [lastEconomicDiscount, setLastEconomicDiscount] = useState(() => {
        const val = Number(config?.pc_desconto_posicao_baixa ?? 25);
        return val > 0 ? val : 25;
    });

    // Idiomatic React pattern for adjusting state when props change without useEffect
    if (config !== prevConfig) {
        setPrevConfig(config);
        setLocalConfig(config);
        const val = Number(config?.pc_desconto_posicao_baixa ?? 25);
        if (val > 0) setLastEconomicDiscount(val);
    }

    const isEconomicEnabled = Number(localConfig.pc_desconto_posicao_baixa ?? 25) > 0;

    const handleToggleEconomic = () => {
        if (isEconomicEnabled) {
            const currentVal = Number(localConfig.pc_desconto_posicao_baixa ?? 25);
            if (currentVal > 0) setLastEconomicDiscount(currentVal);
            handleFieldChange('pc_desconto_posicao_baixa', 0);
        } else {
            handleFieldChange('pc_desconto_posicao_baixa', lastEconomicDiscount > 0 ? lastEconomicDiscount : 25);
        }
    };

    const dirty = Object.keys(localConfig).some(k => localConfig[k] !== config[k]);

    const handleFieldChange = (field, value) => {
        setLocalConfig(prev => ({
            ...prev,
            [field]: value
        }));
    };

    const handleReset = () => {
        setLocalConfig(config);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        // Validation: prices must be positive numbers
        const numericFields = [
            'vl_pequeno_mensal', 'vl_pequeno_trimestral', 'vl_pequeno_semestral', 'vl_pequeno_anual',
            'vl_grande_mensal', 'vl_grande_trimestral', 'vl_grande_semestral', 'vl_grande_anual',
            'vl_taxa_troca'
        ];

        for (const field of numericFields) {
            const val = Number(localConfig[field]);
            if (isNaN(val) || val < 0) {
                alert('Por favor, informe valores monetários válidos (maiores ou iguais a zero).');
                return;
            }
        }

        const discountVal = Number(localConfig.pc_desconto_posicao_baixa);
        if (isNaN(discountVal) || discountVal < 0 || discountVal > 90) {
            alert('O percentual de desconto da Linha Econômica deve estar entre 0% e 90%.');
            return;
        }

        onSave(localConfig);
    };

    return (
        <form className="settings-section-form" onSubmit={handleSubmit}>
            <div className="section-panel-header">
                <div>
                    <h2 className="section-panel-title">Valores de Locação e Taxas</h2>
                    <p className="section-panel-subtitle">
                        Configure a precificação padrão dos armários, planos flexíveis e taxas operacionais.
                    </p>
                </div>
                {dirty && (
                    <div className="section-dirty-indicator" role="status">
                        <span className="dirty-dot" aria-hidden="true" />
                        <span>Alterações não salvas</span>
                    </div>
                )}
            </div>

            {/* Grupo 1: Planos Flexíveis Toggle */}
            <div className="settings-feature-card">
                <div className="feature-card-info">
                    <strong className="feature-card-title">Planos Flexíveis (Mensal e Trimestral)</strong>
                    <p className="feature-card-desc">
                        Permite que os alunos contratem planos curtos de locação durante o fluxo de reserva.
                    </p>
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(localConfig.is_planos_curtos_habilitados)}
                    className={`btn-toggle-switch ${localConfig.is_planos_curtos_habilitados ? 'active' : ''}`}
                    onClick={() => handleFieldChange('is_planos_curtos_habilitados', !localConfig.is_planos_curtos_habilitados)}
                    aria-label="Ativar ou desativar planos flexíveis"
                >
                    {localConfig.is_planos_curtos_habilitados ? (
                        <ToggleRight size={34} className="toggle-icon active" />
                    ) : (
                        <ToggleLeft size={34} className="toggle-icon inactive" />
                    )}
                </button>
            </div>

            {/* Grupo 2: Matriz de Preços */}
            <div className="pricing-matrices-grid">
                {/* Armário Pequeno */}
                <div className="pricing-category-card">
                    <div className="category-card-header">
                        <span className="category-size-tag tag-small">P</span>
                        <div>
                            <h3 className="category-card-title">Armário Pequeno</h3>
                            <span className="category-card-subtitle">Dimensões padrão</span>
                        </div>
                    </div>

                    <div className="pricing-fields-matrix">
                        <div className="form-field-group">
                            <label htmlFor="vl_pequeno_mensal">Mensal</label>
                            <div className="input-currency-box">
                                <span className="currency-prefix">R$</span>
                                <input
                                    id="vl_pequeno_mensal"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={localConfig.vl_pequeno_mensal ?? 25}
                                    onChange={e => handleFieldChange('vl_pequeno_mensal', e.target.value)}
                                    placeholder="25,00"
                                    required
                                />
                            </div>
                        </div>

                        <div className="form-field-group">
                            <label htmlFor="vl_pequeno_trimestral">Trimestral</label>
                            <div className="input-currency-box">
                                <span className="currency-prefix">R$</span>
                                <input
                                    id="vl_pequeno_trimestral"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={localConfig.vl_pequeno_trimestral ?? 45}
                                    onChange={e => handleFieldChange('vl_pequeno_trimestral', e.target.value)}
                                    placeholder="45,00"
                                    required
                                />
                            </div>
                        </div>

                        <div className="form-field-group">
                            <label htmlFor="vl_pequeno_semestral">Semestral</label>
                            <div className="input-currency-box">
                                <span className="currency-prefix">R$</span>
                                <input
                                    id="vl_pequeno_semestral"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={localConfig.vl_pequeno_semestral ?? 70}
                                    onChange={e => handleFieldChange('vl_pequeno_semestral', e.target.value)}
                                    placeholder="70,00"
                                    required
                                />
                            </div>
                        </div>

                        <div className="form-field-group">
                            <label htmlFor="vl_pequeno_anual">Anual</label>
                            <div className="input-currency-box">
                                <span className="currency-prefix">R$</span>
                                <input
                                    id="vl_pequeno_anual"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={localConfig.vl_pequeno_anual ?? 100}
                                    onChange={e => handleFieldChange('vl_pequeno_anual', e.target.value)}
                                    placeholder="100,00"
                                    required
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Armário Grande */}
                <div className="pricing-category-card">
                    <div className="category-card-header">
                        <span className="category-size-tag tag-large">G</span>
                        <div>
                            <h3 className="category-card-title">Armário Grande</h3>
                            <span className="category-card-subtitle">Maior capacidade volumétrica</span>
                        </div>
                    </div>

                    <div className="pricing-fields-matrix">
                        <div className="form-field-group">
                            <label htmlFor="vl_grande_mensal">Mensal</label>
                            <div className="input-currency-box">
                                <span className="currency-prefix">R$</span>
                                <input
                                    id="vl_grande_mensal"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={localConfig.vl_grande_mensal ?? 35}
                                    onChange={e => handleFieldChange('vl_grande_mensal', e.target.value)}
                                    placeholder="35,00"
                                    required
                                />
                            </div>
                        </div>

                        <div className="form-field-group">
                            <label htmlFor="vl_grande_trimestral">Trimestral</label>
                            <div className="input-currency-box">
                                <span className="currency-prefix">R$</span>
                                <input
                                    id="vl_grande_trimestral"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={localConfig.vl_grande_trimestral ?? 65}
                                    onChange={e => handleFieldChange('vl_grande_trimestral', e.target.value)}
                                    placeholder="65,00"
                                    required
                                />
                            </div>
                        </div>

                        <div className="form-field-group">
                            <label htmlFor="vl_grande_semestral">Semestral</label>
                            <div className="input-currency-box">
                                <span className="currency-prefix">R$</span>
                                <input
                                    id="vl_grande_semestral"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={localConfig.vl_grande_semestral ?? 100}
                                    onChange={e => handleFieldChange('vl_grande_semestral', e.target.value)}
                                    placeholder="100,00"
                                    required
                                />
                            </div>
                        </div>

                        <div className="form-field-group">
                            <label htmlFor="vl_grande_anual">Anual</label>
                            <div className="input-currency-box">
                                <span className="currency-prefix">R$</span>
                                <input
                                    id="vl_grande_anual"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={localConfig.vl_grande_anual ?? 150}
                                    onChange={e => handleFieldChange('vl_grande_anual', e.target.value)}
                                    placeholder="150,00"
                                    required
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Grupo 3: Regras Adicionais e Taxas */}
            <div className="settings-feature-card">
                <div className="feature-card-info">
                    <strong className="feature-card-title">Desconto Linha Econômica (Posição Baixo)</strong>
                    <p className="feature-card-desc">
                        Aplica desconto automático e destaque visual aos armários da fileira inferior.
                    </p>
                </div>
                <button
                    type="button"
                    role="switch"
                    aria-checked={isEconomicEnabled}
                    className={`btn-toggle-switch ${isEconomicEnabled ? 'active' : ''}`}
                    onClick={handleToggleEconomic}
                    aria-label="Ativar ou desativar desconto da Linha Econômica"
                >
                    {isEconomicEnabled ? (
                        <ToggleRight size={34} className="toggle-icon active" />
                    ) : (
                        <ToggleLeft size={34} className="toggle-icon inactive" />
                    )}
                </button>
            </div>

            <div className="settings-operational-card">
                <h3 className="operational-card-title">Taxas & Linha Econômica</h3>
                <div className="operational-fields-row">
                    <div className="form-field-group">
                        <label htmlFor="pc_desconto_posicao_baixa">Percentual de Desconto (Posição Baixo)</label>
                        <div className="input-currency-box">
                            <span className="currency-prefix">%</span>
                            <input
                                id="pc_desconto_posicao_baixa"
                                type="number"
                                min="0"
                                max="90"
                                step="1"
                                value={localConfig.pc_desconto_posicao_baixa ?? 25}
                                onChange={e => {
                                    const raw = e.target.value;
                                    if (Number(raw) > 0) setLastEconomicDiscount(Number(raw));
                                    handleFieldChange('pc_desconto_posicao_baixa', raw);
                                }}
                                disabled={!isEconomicEnabled}
                                placeholder="25"
                                required
                            />
                        </div>
                        <span className="field-helper-text">
                            {isEconomicEnabled
                                ? 'Desconto automático aplicado a armários no chão (1% a 90%)'
                                : 'Desconto desativado (0%) — armários inferiores com preço padrão'}
                        </span>
                    </div>

                    <div className="form-field-group">
                        <label htmlFor="vl_taxa_troca">Taxa de Troca de Armário</label>
                        <div className="input-currency-box">
                            <span className="currency-prefix">R$</span>
                            <input
                                id="vl_taxa_troca"
                                type="number"
                                step="0.01"
                                min="0"
                                value={localConfig.vl_taxa_troca ?? 20}
                                onChange={e => handleFieldChange('vl_taxa_troca', e.target.value)}
                                placeholder="20,00"
                                required
                            />
                        </div>
                        <span className="field-helper-text">Cobrada quando o aluno solicita alteração de armário</span>
                    </div>
                </div>
            </div>

            {/* Barra de Ações */}
            <div className="settings-form-actions">
                {dirty && (
                    <button
                        type="button"
                        className="btn-settings-secondary"
                        onClick={handleReset}
                        disabled={isSaving}
                    >
                        <RotateCcw size={16} />
                        <span>Descartar Alterações</span>
                    </button>
                )}
                <button
                    type="submit"
                    className="btn-settings-primary"
                    disabled={isSaving || !dirty}
                >
                    {isSaving ? (
                        <>
                            <span className="spinner-mini-white" aria-hidden="true" />
                            <span>Salvando...</span>
                        </>
                    ) : (
                        <>
                            <Save size={18} />
                            <span>Salvar Valores e Taxas</span>
                        </>
                    )}
                </button>
            </div>
        </form>
    );
};
