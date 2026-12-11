export type QuoteCategory = 'welcome' | 'waveClear' | 'lowHp' | 'victory';

export interface SpideyQuote {
  id: string;
  text: string;
  audioUrl: string;
}

export const SPIDEY_QUOTES: Record<QuoteCategory, SpideyQuote[]> = {
  welcome: [
    {
      id: 'welcome_01',
      text: 'E aí, Olheiro! Frequência conectada. Fica de olho nos pinos vermelhos no mapa — se o bicho pegar por aí, eu entro em ação!',
      audioUrl: '/audio/spidey/welcome_01.mp3',
    },
    {
      id: 'welcome_02',
      text: 'Opa, bom te ver na área! O radar já tá varrendo a cidade inteira. Bora ver o que tá rolando nas ruas hoje?',
      audioUrl: '/audio/spidey/welcome_02.mp3',
    },
  ],
  waveClear: [
    {
      id: 'wave_01',
      text: 'Aquecimento concluído! Agora sim tá ficando divertido.',
      audioUrl: '/audio/spidey/wave_01.mp3',
    },
    {
      id: 'wave_02',
      text: 'Opa, vieram reforços? Ótimo, eu tava mesmo precisando esticar as teias!',
      audioUrl: '/audio/spidey/wave_02.mp3',
    },
    {
      id: 'wave_03',
      text: 'Vocês não cansam não? Ainda bem que eu tomei café hoje!',
      audioUrl: '/audio/spidey/wave_03.mp3',
    },
    {
      id: 'wave_04',
      text: 'Mais uma leva pra conta! Quem é o próximo da fila?',
      audioUrl: '/audio/spidey/wave_04.mp3',
    },
  ],
  lowHp: [
    {
      id: 'low_hp_01',
      text: 'Ai! Essa passou perto... hora de usar mais a cabeça e menos a cara!',
      audioUrl: '/audio/spidey/low_hp_01.mp3',
    },
    {
      id: 'low_hp_02',
      text: 'Sentido-Aranha gritando no máximo! Preciso desviar agora!',
      audioUrl: '/audio/spidey/low_hp_02.mp3',
    },
    {
      id: 'low_hp_03',
      text: 'Traje tá pedindo arrego... sem chance de tomar outro golpe desses!',
      audioUrl: '/audio/spidey/low_hp_03.mp3',
    },
  ],
  victory: [
    {
      id: 'victory_01',
      text: 'Mais limpo que vidro recém-lavado! Área segura, Olheiro.',
      audioUrl: '/audio/spidey/victory_01.mp3',
    },
    {
      id: 'victory_02',
      text: 'E assim se encerra mais um turno! Manda o próximo chamado no radar.',
      audioUrl: '/audio/spidey/victory_02.mp3',
    },
    {
      id: 'victory_03',
      text: 'Tudo embrulhado na teia e pronto pra entrega! Bom trabalho lá fora.',
      audioUrl: '/audio/spidey/victory_03.mp3',
    },
  ],
};

export function pickRandomQuote(category: QuoteCategory): SpideyQuote {
  const list = SPIDEY_QUOTES[category];
  return list[Math.floor(Math.random() * list.length)];
}
