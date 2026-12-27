import { jsPDF } from 'jspdf';

export const hasChinese = (text: string): boolean => {
    return /[\u4e00-\u9fa5]/.test(text);
};

// La fuente NotoSansSC-Regular.ttf (10.3 MB) fue removida para optimizar el peso del despliegue.
export const loadChineseFont = async (_doc: jsPDF): Promise<boolean> => {
    return false;
};
