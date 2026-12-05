import { supabase } from '../config/supabase';
import { fetchPlatformSettings } from './platformService';
import { notifyNewMerchantRegistered } from './telegramService';

export const loginWithGoogleIdToken = async (idToken) => {
    const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
    });

    if (error) throw error;
    if (data?.user) {
        await ensureUserStore(data.user);
    }
    return data;
};

export const loginWithGoogle = async () => {
    const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo: `${window.location.origin}/admin`,
        },
    });

    if (error) throw error;
    return data;
};

export const ensureUserStore = async (user, defaultStoreName = 'Resto eMakan') => {
    if (!user) return;

    // 1. Cek apakah store sudah terdaftar
    const { data: store } = await supabase
        .from('stores')
        .select('id')
        .eq('id', user.id)
        .single();

    if (!store) {
        const platformCfg = await fetchPlatformSettings();
        const trialDays = Math.max(1, Number(platformCfg?.defaultTrialDays) || 14);
        const now = new Date();
        const expiresAt = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000).toISOString();
        const approvalStatus = platformCfg?.registrationPolicy === 'approval' ? 'pending_approval' : 'approved';

        await supabase.from('stores').insert([
            {
                id: user.id,
                name: defaultStoreName,
                owner_id: user.id,
                address: JSON.stringify({
                    approvalStatus,
                    subscriptionPlan: 'trial',
                    subscriptionStatus: 'trial',
                    trialStartedAt: now.toISOString(),
                    subscriptionExpiresAt: expiresAt,
                }),
                logo: '',
            }
        ]);

        notifyNewMerchantRegistered({
            storeName: defaultStoreName,
            email: user.email,
            approvalStatus,
        });
    }

    // 2. Cek apakah user profil sudah terdaftar
    const { data: userProfile } = await supabase
        .from('users')
        .select('id')
        .eq('id', user.id)
        .single();

    if (!userProfile) {
        await supabase.from('users').insert([
            {
                id: user.id,
                email: user.email,
                role: 'admin',
                store_id: user.id,
            }
        ]);
    }
};

export const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
};

export const getUserData = async (uid) => {
    const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', uid)
        .single();

    if (error) return null;
    return data;
};
