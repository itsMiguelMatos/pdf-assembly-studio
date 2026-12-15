# folio. — Oficina de Documentos (versão web)

A versão web mantém a interface da oficina de documentos e roda no navegador. A ordem de saída é a ordem da bancada; cada página é copiada do documento de origem, sem converter o conteúdo do PDF em uma imagem.

## Publicação no GitHub Pages

A versão web está na pasta `docs/`, ao lado do projeto desktop. Após integrar a branch à `main`, no GitHub, abra Settings → Pages → Build and deployment → Deploy from a branch. Selecione `main` e `/docs` e salve. Caso o repositório já use essa pasta ou tenha Pages configurado, confira antes de substituir arquivos ou alterar a configuração.

Endereço esperado após a publicação: https://itsmiguelmatos.github.io/pdf-assembly-studio/

## Teste local

Execute na raiz do repositório:

```sh
python -m http.server 8000 --directory docs
```

Abra http://localhost:8000 no navegador. O aplicativo usa versões fixas de PDF.js e pdf-lib via jsDelivr e fontes Google; é preciso internet para carregar as dependências. Os documentos não são enviados a essas dependências nem a um backend pela aplicação.

## Operações

- Adicionar vários PDFs pelo seletor ou arrastar arquivos para a bancada.
- Reordenar com arraste, pelas setas da barra de página ou Alt + setas quando o cartão estiver em foco.
- Selecionar páginas com Ctrl/Cmd, selecionar todas e limpar seleção.
- Girar, duplicar, remover e renomear rótulos de páginas.
- Abrir o documento de origem pelo clipe ou pelas abas; selecionar páginas, copiar para a sequência ou exportar apenas a seleção.
- Baixar a sequência final. Os rótulos são internos à interface e não modificam o texto original.

## Limites

O conteúdo de página é copiado, preservando texto, vetores e imagens na medida em que a biblioteca suporta; metadados de documento, marcadores, formulários interativos e assinaturas digitais não têm preservação garantida. PDFs protegidos por senha não são aceitos. Não há persistência de sessão: ao recarregar, a bancada é reiniciada. Arquivos grandes exigem memória disponível no dispositivo.

## Verificação realizada

Sintaxe JavaScript verificada com Node.js. Fluxos de interface verificados em Chromium com motores PDF simulados: estado vazio, seleção, importação múltipla, rotação, duplicação, movimento, remoção, ordenação da exportação, extração na aba de origem, rótulos escapados e largura móvel de 390 px. O ambiente de desenvolvimento bloqueou o acesso ao CDN; a renderização e geração com bibliotecas reais ainda precisam de teste de integração com PDFs reais antes da divulgação. Safari/iPhone também não foi testado em dispositivo físico.
