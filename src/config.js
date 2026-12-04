// Configurações do BahLife Launcher.
// Este é o único arquivo que você talvez precise mudar no futuro.

module.exports = {
  // Endereço do arquivo que diz qual é a versão mais nova do jogo.
  ENDERECO_VERSAO: 'https://bahlifegame.com.br/launcher/version.json',

  // Por segurança, o launcher só baixa arquivos destes endereços (sempre https).
  DOMINIOS_PERMITIDOS: ['bahlifegame.com.br', 'www.bahlifegame.com.br'],

  // Nome da pasta onde o jogo é instalado, dentro de %LOCALAPPDATA%
  // (ex.: C:\Users\Fulano\AppData\Local\BahLife\jogo).
  PASTA_DO_JOGO: 'BahLife',

  // Limites contra arquivos defeituosos ou maliciosos.
  TAMANHO_MAXIMO_ZIP: 8 * 1024 ** 3, //  8 GB
  TAMANHO_MAXIMO_EXTRAIDO: 16 * 1024 ** 3, // 16 GB
  MAXIMO_DE_ARQUIVOS: 50000,

  // Fechar o launcher depois de abrir o jogo.
  FECHAR_AO_JOGAR: true,

  // Atualizar o próprio launcher pelo GitHub Releases (só no launcher instalado).
  ATUALIZAR_O_LAUNCHER: true,
};
