'use client';

import React from 'react';
import { Button } from '@/components/Button';
import { PasswordStrengthIndicator } from '@/components/auth/PasswordStrengthIndicator';
import { IconAlertTriangle, IconEye } from '@/components/navigation/TechIcons';
import { ActivityPack, ALGERIA_58_WILAYAS_PROFILES } from '@docteurflotte/contracts';
import { useI18n } from '@/lib/i18n';
import { UseRegisterFormReturn } from '../types';

interface RegisterFormProps {
  form: UseRegisterFormReturn;
}

export function RegisterForm({ form }: RegisterFormProps) {
  const { t, isRtl } = useI18n();
  const {
    formData,
    setField,
    showPassword,
    toggleShowPassword,
    isLoading,
    error,
    handleSubmit,
  } = form;

  return (
    <div>
      {error && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '8px',
            backgroundColor: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#fca5a5',
            fontSize: '13px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <IconAlertTriangle size={16} className="text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Section 1 : Entreprise & Région */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '12px' }}>
          <div>
            <label
              htmlFor="companyName"
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--df-text-main)',
                marginBottom: '5px',
                textAlign: isRtl ? 'right' : 'left',
              }}
            >
              {t('auth.register.form.companyNameLabel')}
            </label>
            <input
              id="companyName"
              name="companyName"
              type="text"
              required
              autoComplete="organization"
              value={formData.companyName}
              onChange={(e) => setField('companyName', e.target.value)}
              placeholder={t('auth.register.form.companyNamePlaceholder')}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: 'var(--df-bg-surface-2)',
                border: '1px solid var(--df-border-subtle)',
                color: 'var(--df-text-main)',
                fontSize: '13.5px',
                outline: 'none',
                boxSizing: 'border-box',
                textAlign: isRtl ? 'right' : 'left',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="wilayaCode"
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--df-text-main)',
                marginBottom: '5px',
                textAlign: isRtl ? 'right' : 'left',
              }}
            >
              {t('auth.register.form.wilayaLabel')}
            </label>
            <select
              id="wilayaCode"
              name="wilayaCode"
              value={formData.wilayaCode}
              onChange={(e) => setField('wilayaCode', Number(e.target.value))}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: 'var(--df-bg-surface-2)',
                border: '1px solid var(--df-border-subtle)',
                color: 'var(--df-text-main)',
                fontSize: '13px',
                outline: 'none',
                boxSizing: 'border-box',
                textAlign: isRtl ? 'right' : 'left',
              }}
            >
              {ALGERIA_58_WILAYAS_PROFILES.map((w) => (
                <option key={w.code} value={w.code}>
                  {String(w.code).padStart(2, '0')} — {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* NIF Optionnel */}
        <div>
          <label
            htmlFor="taxNif"
            style={{
              display: 'block',
              fontSize: '12.5px',
              fontWeight: 500,
              color: 'var(--df-text-muted)',
              marginBottom: '4px',
              textAlign: isRtl ? 'right' : 'left',
            }}
          >
            {t('auth.register.form.taxNifLabel')}{' '}
            <span style={{ fontSize: '11px' }}>{t('auth.register.form.taxNifOptional')}</span>
          </label>
          <input
            id="taxNif"
            name="taxNif"
            type="text"
            value={formData.taxNif}
            onChange={(e) => setField('taxNif', e.target.value)}
            placeholder={t('auth.register.form.taxNifPlaceholder')}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '8px',
              backgroundColor: 'var(--df-bg-surface-2)',
              border: '1px solid var(--df-border-subtle)',
              color: 'var(--df-text-main)',
              fontSize: '13px',
              outline: 'none',
              boxSizing: 'border-box',
              direction: 'ltr',
              textAlign: isRtl ? 'right' : 'left',
            }}
          />
        </div>

        {/* Section 2 : Prénom et Nom */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label
              htmlFor="adminFirstName"
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--df-text-main)',
                marginBottom: '5px',
                textAlign: isRtl ? 'right' : 'left',
              }}
            >
              {t('auth.register.form.firstNameLabel')}
            </label>
            <input
              id="adminFirstName"
              name="adminFirstName"
              type="text"
              required
              autoComplete="given-name"
              value={formData.adminFirstName}
              onChange={(e) => setField('adminFirstName', e.target.value)}
              placeholder={t('auth.register.form.firstNamePlaceholder')}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: 'var(--df-bg-surface-2)',
                border: '1px solid var(--df-border-subtle)',
                color: 'var(--df-text-main)',
                fontSize: '13.5px',
                outline: 'none',
                boxSizing: 'border-box',
                textAlign: isRtl ? 'right' : 'left',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="adminLastName"
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--df-text-main)',
                marginBottom: '5px',
                textAlign: isRtl ? 'right' : 'left',
              }}
            >
              {t('auth.register.form.lastNameLabel')}
            </label>
            <input
              id="adminLastName"
              name="adminLastName"
              type="text"
              required
              autoComplete="family-name"
              value={formData.adminLastName}
              onChange={(e) => setField('adminLastName', e.target.value)}
              placeholder={t('auth.register.form.lastNamePlaceholder')}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: 'var(--df-bg-surface-2)',
                border: '1px solid var(--df-border-subtle)',
                color: 'var(--df-text-main)',
                fontSize: '13.5px',
                outline: 'none',
                boxSizing: 'border-box',
                textAlign: isRtl ? 'right' : 'left',
              }}
            />
          </div>
        </div>

        {/* Email */}
        <div>
          <label
            htmlFor="adminEmail"
            style={{
              display: 'block',
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--df-text-main)',
              marginBottom: '5px',
              textAlign: isRtl ? 'right' : 'left',
            }}
          >
            {t('auth.register.form.adminEmailLabel')}
          </label>
          <input
            id="adminEmail"
            name="adminEmail"
            type="email"
            required
            autoComplete="email"
            value={formData.adminEmail}
            onChange={(e) => setField('adminEmail', e.target.value)}
            placeholder={t('auth.register.form.adminEmailPlaceholder')}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '8px',
              backgroundColor: 'var(--df-bg-surface-2)',
              border: '1px solid var(--df-border-subtle)',
              color: 'var(--df-text-main)',
              fontSize: '13.5px',
              outline: 'none',
              boxSizing: 'border-box',
              direction: 'ltr',
              textAlign: isRtl ? 'right' : 'left',
            }}
          />
        </div>

        {/* Mot de passe et confirmation */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div>
            <label
              htmlFor="adminPassword"
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--df-text-main)',
                marginBottom: '5px',
                textAlign: isRtl ? 'right' : 'left',
              }}
            >
              {t('auth.register.form.adminPasswordLabel')}
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="adminPassword"
                name="adminPassword"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={formData.adminPassword}
                onChange={(e) => setField('adminPassword', e.target.value)}
                placeholder={t('auth.register.form.adminPasswordPlaceholder')}
                style={{
                  width: '100%',
                  padding: isRtl ? '10px 12px 10px 36px' : '10px 36px 10px 12px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--df-bg-surface-2)',
                  border: '1px solid var(--df-border-subtle)',
                  color: 'var(--df-text-main)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box',
                  direction: 'ltr',
                  textAlign: isRtl ? 'right' : 'left',
                }}
              />
              <button
                type="button"
                onClick={toggleShowPassword}
                aria-label={showPassword ? t('auth.login.form.hidePassword') : t('auth.login.form.showPassword')}
                style={{
                  position: 'absolute',
                  [isRtl ? 'left' : 'right']: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--df-text-muted)',
                  cursor: 'pointer',
                  padding: '2px',
                }}
              >
                <IconEye size={16} />
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--df-text-main)',
                marginBottom: '5px',
                textAlign: isRtl ? 'right' : 'left',
              }}
            >
              {t('auth.register.form.confirmPasswordLabel')}
            </label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={formData.confirmPassword}
              onChange={(e) => setField('confirmPassword', e.target.value)}
              placeholder={t('auth.register.form.confirmPasswordPlaceholder')}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: 'var(--df-bg-surface-2)',
                border:
                  formData.confirmPassword && formData.confirmPassword !== formData.adminPassword
                    ? '1px solid #ef4444'
                    : '1px solid var(--df-border-subtle)',
                color: 'var(--df-text-main)',
                fontSize: '13px',
                outline: 'none',
                boxSizing: 'border-box',
                direction: 'ltr',
                textAlign: isRtl ? 'right' : 'left',
              }}
            />
          </div>
        </div>

        {formData.adminPassword && (
          <PasswordStrengthIndicator password={formData.adminPassword} />
        )}

        {/* Profil Métier */}
        <div>
          <label
            htmlFor="activityPack"
            style={{
              display: 'block',
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--df-text-main)',
              marginBottom: '5px',
              textAlign: isRtl ? 'right' : 'left',
            }}
          >
            {t('auth.register.form.activityPackLabel')}
          </label>
          <select
            id="activityPack"
            name="activityPack"
            value={formData.activityPack}
            onChange={(e) => setField('activityPack', e.target.value as ActivityPack)}
            style={{
              width: '100%',
              padding: '10px 12px',
              borderRadius: '8px',
              backgroundColor: 'var(--df-bg-surface-2)',
              border: '1px solid var(--df-border-subtle)',
              color: 'var(--df-text-main)',
              fontSize: '13px',
              outline: 'none',
              boxSizing: 'border-box',
              textAlign: isRtl ? 'right' : 'left',
            }}
          >
            <option value={ActivityPack.TRANSPORT}>{t('auth.register.form.activityTransport')}</option>
            <option value={ActivityPack.CONSTRUCTION}>{t('auth.register.form.activityConstruction')}</option>
            <option value={ActivityPack.LIGHT_VEHICLES}>{t('auth.register.form.activityLight')}</option>
            <option value={ActivityPack.CUSTOM}>{t('auth.register.form.activityCustom')}</option>
          </select>
        </div>

        <div style={{ marginTop: '6px' }}>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            {isLoading ? t('auth.register.form.submittingBtn') : t('auth.register.form.submitBtn')}
          </Button>
        </div>
      </form>
    </div>
  );
}
