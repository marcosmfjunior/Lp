# Kabinet — landing page (multiproduto)

Página única e estática (`index.html`, sem build). É só abrir no navegador ou publicar o arquivo como está.

Nova versão da landing de kabinetcollectors.com. A identidade continua a mesma: paleta papel/pátina/latão, Bodoni Moda + Archivo + IBM Plex Mono, cantos retos, linhas finas e o medalhão 1565. O que muda é a narrativa, que agora segue o modelo "um propósito, vários produtos".

## Estrutura

| # | Seção | Papel na narrativa |
|---|-------|--------------------|
| — | Faixa superior + menu **Products** | Atalho para o produto mais procurado (Concierge) e menu com os três produtos |
| 1 | **Hero** | Propósito ("Know the price. Reach the market.") e logo abaixo o mapa dos 3 produtos, cada um com pilar, frase e público |
| 2 | **Why it matters** | O problema (preço opaco + baixa liquidez) e os dois pilares, cada um ligado aos produtos que o entregam |
| 3 | **Who it’s for** | Seletor por perfil (dono, colecionador, herdeiro, vendedor, family office), que indica por onde começar e o passo seguinte |
| 4 | **Three products. One purpose.** | Uma seção por produto: público, como funciona, CTA próprio e mockup ilustrativo |
| 5 | **The record** | O registro único que conecta os três produtos (cada campo indica qual produto o usa) e o roadmap de categorias |
| 6 | How we work · Why 1565 · Company | Mantidos da versão atual |
| 7 | **Where would you like to start?** | Fechamento com uma porta por produto |

## Para adicionar um produto novo

1. Card no mapa do hero (`.map-grid`).
2. Item no menu (`#products-menu`).
3. Bloco `<article class="prod">` na seção `#products` (alterne `prod--flip`).
4. Porta em `#contact` (`.doors`) e link no rodapé.
5. Se fizer sentido, inclua o produto nas rotas do seletor `#who`.

Os valores nos mockups são ilustrativos e estão sinalizados como tal na própria página e no aviso legal do rodapé.
