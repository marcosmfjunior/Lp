# Coin Groups — campanhas por grupo

Extensão Chrome (sem build) para divulgar links da eBay Partner Network em grupos de moedas e saber quais grupos rendem.

## Instalar

1. `chrome://extensions` → **Modo do desenvolvedor** → **Carregar sem compactação** → esta pasta.
2. No painel, em **Configurar**, informe o Campaign ID da EPN (10 dígitos).
3. Gere um link do mesmo anúncio no gerador da EPN e compare `mkrid`, `siteid` e `campid` com o da extensão.

## Rotina

| Etapa | A extensão faz | Você faz |
|---|---|---|
| Ronda diária | Lembra e abre 3 buscas, em rodízio | Escolhe o grupo, lê as regras, pede entrada, salva pelo ícone |
| Publicar | Gera texto com `#ad` e link único, copia e abre o grupo | Cola, publica e clica em **Publiquei** |
| Resultados | Cruza o CSV da EPN com os posts e dá o veredito | Exporta o CSV da EPN e importa |

Custom ID `g0007p00032` = grupo 7, post 32. O nome da campanha fica ligado ao post no painel.
Se quiser separar um grupo também dentro da EPN, crie lá uma campanha e cole o Campaign ID na linha do grupo.

## Limites de propósito

A extensão não pede entrada, não aceita regras, não lê páginas do Facebook e não publica sozinha.
Só libera grupos marcados como **Membro** e **Permite links**, respeitando o intervalo e o limite diário.

Os dados ficam só neste navegador: use **Baixar backup**.

## Testes

`node --test test/*.mjs`
