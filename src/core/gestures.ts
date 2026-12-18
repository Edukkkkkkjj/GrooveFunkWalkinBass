// Classificador puro de gestos de Bandleader sobre landmarks de mão do MediaPipe Hands (21 pontos).
// 100% local e testável (sem enviar vídeo para servidor).

export interface HandLandmark {
  x: number; // 0 (esquerda) .. 1 (direita)
  y: number; // 0 (topo) .. 1 (base)
  z?: number;
}

const dist2 = (a: HandLandmark, b: HandLandmark) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Reconhece o sinal de Bandleader: "Punho cerrado levantado"
 * - Todos os 4 dedos principais (indicador 8, médio 12, anelar 16, mínimo 20) dobrados em direção à palma/punho
 * - Mão erguida na parte superior/média do quadro (wrist.y < 0.78 e nó médio < 0.68)
 */
export function isRaisedClosedFist(landmarks: HandLandmark[]): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];

  // Mão precisa estar levantada (não descansando na parte de baixo do vídeo)
  if (wrist.y > 0.78 || middleMcp.y > 0.68) return false;

  // Para cada um dos 4 dedos (tip vs pip): no punho fechado, a ponta fica mais próxima do punho que a articulação PIP
  const fingers: [number, number][] = [
    [8, 6],   // indicador
    [12, 10], // médio
    [16, 14], // anelar
    [20, 18], // mínimo
  ];
  let curledCount = 0;
  for (const [tipIdx, pipIdx] of fingers) {
    const tipDist = dist2(landmarks[tipIdx], wrist);
    const pipDist = dist2(landmarks[pipIdx], wrist);
    if (tipDist < pipDist * 1.06) curledCount++;
  }
  return curledCount >= 4;
}
