# Feedback do site

O botão **Feedback** (canto inferior esquerdo) grava na coleção `feedback` do Firestore
(plano gratuito Spark). Não precisa de login.

## Ativar (uma vez, e a cada mudança nas regras)

1. Abra o [console do Firebase](https://console.firebase.google.com/), projeto **apexView**.
2. Firestore Database → **Regras**.
3. Cole o conteúdo de `firebase/firestore.rules` e clique em **Publicar**.

Sem a regra publicada, o envio é recusado e o site mostra "Não foi possível enviar agora".

## Ler as respostas

Console do Firebase → Firestore Database → **Dados** → coleção `feedback`.
Não há aviso por e-mail (exigiria Cloud Functions, do plano pago).

| Campo | Conteúdo |
|---|---|
| `kind` | `bug`, `idea` ou `other` |
| `message` | texto (5 a 1000 caracteres) |
| `contact` | opcional (até 120) |
| `page` | página em que a pessoa estava |
| `lang` | `pt` ou `en` |
| `createdAt` | data do envio |

## Spam

As regras limitam o formato, mas não a quantidade de envios, e a cota gratuita é a mesma do
Bolão. Se houver abuso: exigir o login com Google (`request.auth != null` na regra) ou
ligar o App Check.
