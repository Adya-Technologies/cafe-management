import QRCode from 'qrcode';

/**
 * Nepali merchant QR codes (Fonepay, NepalPay, and the eSewa/Khalti merchant codes on those
 * networks) are EMVCo text: a list of fields, each a 2-digit tag, 2-digit length and value.
 * A counter QR has no amount. Adding the amount (54) and remark (62.08) and resealing the
 * checksum (63) makes a QR for one bill, paid into the same merchant account.
 */
type Field = [tag: string, value: string];

const AMOUNT = '54';
const ADDITIONAL_DATA = '62';
const CHECKSUM = '63';
const REMARK = '08';
const MAX_REMARK = 25;

const parseFields = (text: string): Field[] | null => {
    const fields: Field[] = [];
    let at = 0;
    while (at < text.length) {
        const header = /^(\d{2})(\d{2})/.exec(text.slice(at, at + 4));
        if (!header) return null;
        const end = at + 4 + Number(header[2]);
        if (end > text.length) return null;
        fields.push([header[1]!, text.slice(at + 4, end)]);
        at = end;
    }
    return fields;
};

const writeFields = (fields: Field[]) =>
    fields.map(([tag, value]) => `${tag}${String(value.length).padStart(2, '0')}${value}`).join('');

/** CRC-16/CCITT-FALSE, as EMVCo asks for. */
export const checksum = (text: string) => {
    let crc = 0xffff;
    for (const byte of Buffer.from(text, 'utf8')) {
        crc ^= byte << 8;
        for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
};

const valueOf = (fields: Field[], tag: string) => fields.find(([name]) => name === tag)?.[1];

/** Replaces a field where it stands, or puts it before the first higher tag. */
const setField = (fields: Field[], tag: string, value: string): Field[] => {
    if (valueOf(fields, tag) !== undefined) return fields.map((field) => (field[0] === tag ? [tag, value] : field));
    const next = fields.findIndex(([name]) => name > tag);
    const at = next === -1 ? fields.length : next;
    return [...fields.slice(0, at), [tag, value], ...fields.slice(at)];
};

/** Checks the text inside a cafe's counter QR. Throws a message the owner can act on. */
export const readMerchantQr = (input: string) => {
    const text = input.trim();
    const fields = text.startsWith('000201') ? parseFields(text) : null;
    if (!fields) {
        throw new Error(
            'This is not a merchant payment QR. Use the shop QR your bank, Fonepay, eSewa or Khalti gave your cafe, not a personal one.'
        );
    }
    const last = fields[fields.length - 1]!;
    if (last[0] !== CHECKSUM || last[1].toUpperCase() !== checksum(text.slice(0, -4))) {
        throw new Error('This QR was not read correctly. Try a clearer, straight photo of it.');
    }
    if (valueOf(fields, '53') !== '524' || !fields.some(([tag]) => tag >= '02' && tag <= '51')) {
        throw new Error('This QR does not take payments in Nepali rupees.');
    }
    if (valueOf(fields, AMOUNT) !== undefined) {
        throw new Error('This QR is for one fixed amount. Use the counter QR where the customer types the amount.');
    }
    return { text, fields, merchantName: valueOf(fields, '59')?.trim() || 'Your cafe' };
};

/** Turns the counter QR into a QR for one bill. */
export const billQrText = (merchantQr: string, amount: number, remark: string) => {
    if (!Number.isFinite(amount) || amount < 0.01 || amount > 9_999_999) throw new Error('Enter an amount above 0');
    const { fields } = readMerchantQr(merchantQr);
    const extra = parseFields(valueOf(fields, ADDITIONAL_DATA) ?? '') ?? [];
    const cleanRemark = remark.replace(/[^A-Za-z0-9 .-]/g, '').trim().slice(0, MAX_REMARK).trim();

    let bill = fields.filter(([tag]) => tag !== CHECKSUM);
    bill = setField(bill, '01', '12'); // 12 = for one payment, 11 = reusable
    bill = setField(bill, AMOUNT, amount.toFixed(2));
    if (cleanRemark) {
        const data = writeFields(setField(extra, REMARK, cleanRemark));
        if (data.length <= 99) bill = setField(bill, ADDITIONAL_DATA, data);
    }
    const body = `${writeFields(bill)}${CHECKSUM}04`;
    return body + checksum(body);
};

const IMAGE = { errorCorrectionLevel: 'M', margin: 4, width: 480 } as const;

export const qrDataUrl = (text: string) => QRCode.toDataURL(text, IMAGE);
export const qrPng = (text: string) => QRCode.toBuffer(text, IMAGE);

type PayableOrder = {
    id: string;
    tokenNumber: number | null;
    totalAmount: unknown;
    status: string;
    paidAt: Date | null;
    branch?: { paymentQr: string | null } | null;
    table?: { label: string } | null;
};

/** What the payer sees as the remark, so staff can match the money to the order. */
export const orderRemark = (order: Pick<PayableOrder, 'id' | 'tokenNumber' | 'table'>) =>
    [`Order ${order.tokenNumber ?? order.id.slice(-6).toUpperCase()}`, order.table && `Table ${order.table.label}`]
        .filter(Boolean)
        .join(' ');

/** The QR text for an unpaid order, or null when there is nothing to pay or no merchant QR is set. */
export const orderQrText = (order: PayableOrder) => {
    const amount = Number(order.totalAmount);
    if (!order.branch?.paymentQr || order.paidAt || order.status === 'CANCELLED' || amount <= 0) return null;
    return billQrText(order.branch.paymentQr, amount, orderRemark(order));
};
