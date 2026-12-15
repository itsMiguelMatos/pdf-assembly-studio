# folio. Oficina de Documentos (versão web)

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

## Importação de formatos misturados

A bancada aceita PDF, DOCX, JPEG e PNG juntos. O tipo é identificado pela assinatura interna. O PDF original é copiado quando possível; uma falha na miniatura não impede a montagem. PDFs recuperáveis que não podem ser copiados podem ser convertidos em imagens somente mediante confirmação, perdendo a camada de texto pesquisável. Arquivos realmente inválidos ou protegidos podem ser recusados.

DOCX é reconstruído localmente em A4: texto selecionável, títulos básicos, listas, texto de tabelas e imagens PNG/JPEG incorporadas. Não é uma reprodução exata do Word: paginação, fontes, cabeçalhos, estilos complexos e alguns caracteres podem mudar. JPG/PNG são ajustados a páginas A4. O antigo .doc não é suportado. Limites: 100 MB por arquivo, 1000 páginas por documento e 1500 na sequência. Nenhum conversor externo recebe os documentos.

## Privacidade e descarte da sessão

O GitHub Pages hospeda apenas os arquivos públicos da aplicação. Os PDFs selecionados, nomes de arquivos, miniaturas, ordem das páginas e resultado da montagem são processados na memória do navegador. O Folio não envia documentos ao GitHub, não possui banco de dados ou histórico de documentos no servidor e não usa armazenamento persistente da sessão no navegador.

Ao sair, navegar para outra página ou recarregar, a sessão é descartada. O botão **Limpar sessão** permite fazer isso manualmente, inclusive durante o processamento. Links temporários de download são revogados. Os arquivos originais e os PDFs que o visitante já salvou no dispositivo não são excluídos.

O GitHub e os provedores das bibliotecas e fontes podem receber metadados normais de acesso, como endereço IP. O navegador pode guardar os arquivos estáticos do site em cache. Isso não equivale ao armazenamento dos PDFs. Não é possível garantir apagamento forense de todas as cópias em memória, cache administrado pelo navegador ou pelo sistema operacional; a aplicação não é uma ferramenta de anonimização ou redação de documentos.

## Operações

- Adicionar PDFs, DOCX, JPG e PNG pelo seletor ou arrastar arquivos para a bancada.
- Reordenar com arraste, pelas setas da barra de página ou Alt + setas quando o cartão estiver em foco.
- Selecionar páginas com Ctrl/Cmd, selecionar todas e limpar seleção.
- Girar, duplicar, remover e renomear rótulos de páginas.
- Abrir o documento de origem pelo clipe ou pelas abas; selecionar páginas, copiar para a sequência ou exportar apenas a seleção.
- Baixar a sequência final. Os rótulos são internos à interface e não modificam o texto original.

## Limites

O conteúdo de página é copiado, preservando texto, vetores e imagens na medida em que a biblioteca suporta; metadados de documento, marcadores, formulários interativos e assinaturas digitais não têm preservação garantida. PDFs protegidos por senha não são aceitos. Não há persistência de sessão: ao recarregar, a bancada é reiniciada. Arquivos grandes exigem memória disponível no dispositivo.

## Verificação realizada

Sintaxe JavaScript verificada com Node.js. Fluxos de interface verificados em Chromium com motores PDF simulados: estado vazio, seleção, importação múltipla, rotação, duplicação, movimento, remoção, ordenação da exportação, extração na aba de origem, rótulos escapados e largura móvel de 390 px. O ambiente de desenvolvimento bloqueou o acesso ao CDN; a renderização e geração com bibliotecas reais ainda precisam de teste de integração com PDFs reais antes da divulgação. Safari/iPhone também não foi testado em dispositivo físico.
