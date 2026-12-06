# Editor de Save do Stardew Valley

Editor de save que roda no navegador. O arquivo é lido localmente, e o editor gera uma cópia com as alterações.

## Novidades desta versão

- O resumo do save agora permite somar ou subtrair **1, 2, 5, 10, 100, 1.000 ou 10.000 ouros** por clique. O saldo atualiza na hora, a subtração para em zero e a edição pode ser desfeita.
- A interface ganhou modos claro e escuro. O modo escuro usa tons de cinza, preto e branco, e o cabeçalho ocupa menos espaço em telas estreitas antes de abrir um save.
- O seletor de qualidade agora mostra estrelas coloridas para Prata, Ouro e Irídio.
- Os controles de desfazer e baixar o save ficam disponíveis tanto na Mochila quanto em Missões.

## Como usar

**Para usar o editor, baixe apenas o HTML e abra com dois cliques.** Ele funciona offline, sem instalar Node.js, abrir o CMD ou iniciar um servidor. O Node.js é usado apenas no desenvolvimento para gerar o HTML único, que já está pronto para download.

1. Abra [Editor Stardew Valley.html](./Editor%20Stardew%20Valley.html) neste repositório e use **Download raw file**. Abra o HTML baixado no navegador.
2. Clique em **Abrir save** e selecione o arquivo principal da fazenda. No Windows, abra `%AppData%\StardewValley\Saves` no Explorador e entre na pasta da fazenda. O arquivo principal tem o mesmo nome da pasta.
3. Confira o **Resumo do save**. Ele mostra o nome do jogador, a fazenda, a data no jogo e o saldo. Abra **Editar dinheiro** para somar ou subtrair 1, 2, 5, 10, 100, 1.000 ou 10.000 ouros por clique.
4. No **Catálogo**, procure pelo nome ou ID. Nos controles do item selecionado, ajuste a quantidade e, quando disponível, a qualidade. O modo automático destaca onde os itens entrarão. Com **Escolher slot**, você pode apontar um espaço vazio ou uma pilha compatível. Clique em **Adicionar à cópia**.
5. Para editar o que já está na mochila, clique no slot. Em itens empilháveis, o campo abre com a quantidade atual. Digite o novo total e clique em **Aplicar quantidade**. Use **Excluir item** para esvaziar o slot ou **Desfazer última alteração** para reverter uma edição.
6. Clique em **Baixar save editado**. Para aplicar as alterações no jogo, guarde uma cópia do save original e substitua o arquivo principal pelo exportado. Feche o jogo antes de substituir o arquivo para evitar que a sessão aberta grave por cima da edição. Depois, abra a fazenda novamente.

## Missões

Abra a aba **! Missões** e clique em um título para ver os dados disponíveis do diário, como objetivo, prazo e recompensa. Nas missões de entrega, o editor indica quando a quantidade pedida está na mochila ou pode ser reunida com os itens dos baús da fazenda. Os detalhes mostram as quantidades e as coordenadas dos baús que contêm o item.


## Créditos

Stardew Valley e os ícones do jogo são de ConcernedApe. [Stardew Valley Wiki em português](https://pt.stardewvalleywiki.com/Stardew_Valley_Wiki) é a referência dos itens e ícones. As licenças de [Pixelify Sans](https://github.com/google/fonts/tree/main/ofl/pixelifysans) e [Roboto](https://fonts.google.com/specimen/Roboto) estão em [LICENSE-FONTS.txt](./LICENSE-FONTS.txt). O comando de geração também inclui esses avisos no HTML de distribuição.
