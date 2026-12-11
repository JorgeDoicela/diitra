export { formatNombre } from '../../../../../utils/textFormat';

export const formatWhatsappLink = (phone: string | null | undefined): string => {
    if (!phone) return '';
    const cleanPhone = phone.replace(/\D/g, '').replace(/^0/, '');
    return `https://wa.me/593${cleanPhone}`;
};
