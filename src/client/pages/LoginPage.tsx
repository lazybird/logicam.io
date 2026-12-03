import React, { useState, useEffect } from 'react';
import { Phone, LogIn, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PinKeypad } from '../components/PinKeypad';
import { api } from '../lib/api';

interface DemoAccount {
  role: string;
  name: string;
  phone: string;
  rawPhone: string;
  organization: string;
  badge: string;
  pin: string;
}

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    api
      .get<DemoAccount[]>('/api/auth/demo-accounts')
      .then(setDemoAccounts)
      .catch(() => {});
  }, []);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!phone.trim()) {
      setError('Veuillez renseigner votre numéro de téléphone');
      return;
    }
    if (pin.length !== 4) {
      setError('Le code PIN doit comporter 4 chiffres');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      await login(phone, pin);
    } catch (err: any) {
      setError(err?.message || 'Identifiants invalides');
      setPin('');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Soumission automatique lorsque le 4ème chiffre est entré
  const handlePinChange = (newPin: string) => {
    setPin(newPin);
    if (newPin.length === 4 && phone.trim() && !isSubmitting) {
      setTimeout(() => {
        setIsSubmitting(true);
        setError(null);
        login(phone, newPin).catch((err: any) => {
          setError(err?.message || 'Code PIN incorrect');
          setPin('');
          setIsSubmitting(false);
        });
      }, 150);
    }
  };

  const handleSelectDemo = (account: DemoAccount) => {
    setPhone(account.phone);
    setPin(account.pin);
    setError(null);
    setIsSubmitting(true);
    login(account.phone, account.pin).catch((err: any) => {
      setError(err?.message || 'Erreur de connexion');
      setPin('');
      setIsSubmitting(false);
    });
  };

  const hasDemo = demoAccounts.length > 0;

  // Connexion rapide : compte démo unique (le endpoint n'existe qu'en DEMO_MODE=true)
  const handleQuickDemo = () => {
    if (demoAccounts.length > 0) handleSelectDemo(demoAccounts[0]);
  };

  return (
    <div className="min-h-[100dvh] bg-[#0b1326] text-on-surface flex flex-col items-center justify-center p-3 md:p-4 relative overflow-hidden">
      {/* Texture industrielle d'arrière-plan */}
      <div
        className="absolute inset-0 z-0 opacity-20 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 50%, rgba(255, 140, 0, 0.12) 0%, transparent 60%), linear-gradient(to right, rgba(15, 23, 42, 0.8), rgba(15, 23, 42, 0.8))',
        }}
      />

      {/* Carte principale d'authentification (2 colonnes sur desktop quand la démo est active) */}
      <div
        className={`w-full ${
          hasDemo ? 'max-w-md md:max-w-3xl' : 'max-w-md'
        } p-4 md:p-6 bg-surface border border-[#334155] rounded-xl flex flex-col gap-3 md:gap-4 relative z-10 shadow-2xl`}
      >
        {/* En-tête */}
        <div className="text-center flex flex-col items-center gap-1">
          <div className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-[#ff8c00]"></span>
            <h1 className="font-sans text-2xl font-bold tracking-tight text-[#ffb77d]">LogiCam.io</h1>
          </div>
          <p className="font-sans text-sm text-slate-400">
            Connectez-vous avec votre téléphone et votre code PIN
          </p>
        </div>

        {/* Message d'erreur */}
        {error && (
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-950/50 border border-red-500/40 text-red-200 font-sans text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <div className={`grid gap-3 md:gap-6 ${hasDemo ? 'md:grid-cols-2' : ''}`}>
          {/* Connexion rapide démo (compte unique) : en premier sur mobile, à droite sur desktop */}
          {hasDemo && (
            <div className="order-1 md:order-2 flex flex-col justify-center gap-2 md:border-l md:border-[#334155] md:pl-6">
              <button
                type="button"
                onClick={handleQuickDemo}
                disabled={isSubmitting}
                data-testid="quick-demo-login"
                className="w-full bg-[#1c263f] hover:bg-[#243150] active:scale-[0.99] border border-[#334155] text-slate-100 font-sans font-semibold text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff8c00] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Connexion en cours...' : 'Accès démo rapide'}
              </button>
              <p className="font-sans text-xs text-slate-400 text-center">
                Compte de démonstration administrateur
              </p>
            </div>
          )}

          {/* Formulaire */}
          <form onSubmit={handleSubmit} className="order-2 md:order-1 flex flex-col gap-2.5">
            {/* Champ Téléphone */}
            <div className="relative">
              <label className="sr-only font-sans" htmlFor="phone">
                Numéro de téléphone
              </label>
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Téléphone (77 123 45 67)"
                disabled={isSubmitting}
                className="w-full bg-[#020617] border border-[#334155] rounded-lg focus:outline-none focus:border-[#ff8c00] focus-visible:ring-2 focus-visible:ring-[#ff8c00]/40 pl-10 pr-3 py-2.5 font-mono text-sm text-on-surface placeholder:text-slate-400 transition-colors"
              />
            </div>

            {/* Saisie PIN */}
            <PinKeypad pin={pin} onChange={handlePinChange} disabled={isSubmitting} />

            {/* Bouton de Connexion */}
            <button
              type="submit"
              disabled={isSubmitting || pin.length < 4}
              className="w-full bg-[#ff8c00] hover:bg-[#ff8c00]/90 active:scale-[0.99] text-[#0f172a] font-sans font-semibold text-sm py-2.5 rounded-lg flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff8c00] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <LogIn className="w-4 h-4" />
              {isSubmitting ? 'Connexion en cours...' : 'Se connecter'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
