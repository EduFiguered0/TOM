# Changelog

## [0.8.0](https://github.com/EduFiguered0/TOM/compare/v0.7.0...v0.8.0) (2026-11-30)


### Novidades

* **api:** rotas do responsável pelos dependentes (cadastro, inscrição, rodada, reporte, foto) ([3a2bab5](https://github.com/EduFiguered0/TOM/commit/3a2bab5c65b77e0d985dd04832f2b67ad677851e))
* **conta:** e-mail opcional só para dependente sem login, responsável e onBehalfOf no modelo ([6e98ffb](https://github.com/EduFiguered0/TOM/commit/6e98ffb380b415ea1c99c228a8d455242ebd3d80))
* **conta:** responsável cadastra, lista, remove e age pelos dependentes ([dc6fac2](https://github.com/EduFiguered0/TOM/commit/dc6fac283689f024a685298418d5a5ab194871ab))
* **inscrição:** responsável inscreve dependente; juiz do evento não ([e5c87bf](https://github.com/EduFiguered0/TOM/commit/e5c87bfe613b834d25b52bfb8ddea429c1c413bc))
* landing de ingressos GoodGame (OTS Championship) ([ae48ecf](https://github.com/EduFiguered0/TOM/commit/ae48ecf1110df21b6ec777ed90acc14bab40dee2))
* **landing:** API de cadastro e liberação do checkout com registro de intenção ([c481a37](https://github.com/EduFiguered0/TOM/commit/c481a3706e2164569ea784ff0e06e55d4a4aceba))
* **landing:** domínio de lead, origem, eventos e termos versionados ([72aaf0c](https://github.com/EduFiguered0/TOM/commit/72aaf0c416662fb7833c9ede4a0ae4425c449b73))
* **landing:** repositório DynamoDB de leads, consentimentos e intenções ([0910eca](https://github.com/EduFiguered0/TOM/commit/0910eca7b8088d2391e83df3a8a255ce832a6179))
* **landing:** script de publicação e documentação ([8c7dc06](https://github.com/EduFiguered0/TOM/commit/8c7dc06159f7dcd860a2886e54cda45fa9d1e695))
* **landing:** site da landing com cadastro e termos ([99e233c](https://github.com/EduFiguered0/TOM/commit/99e233c59fa8092b2efe3313aa8758d47b12ad1a))
* **landing:** stack AWS da landing (tabela, API, cliente de login e CloudFront) ([e42b781](https://github.com/EduFiguered0/TOM/commit/e42b781412e763868631033ddb3454f20fea95fc))
* responsável com dependentes (pai com filhos num celular só) ([dc93008](https://github.com/EduFiguered0/TOM/commit/dc930080dae59e7298faebbda7fda5011d1505de))
* **round:** jogador reporta empate ([45e9d13](https://github.com/EduFiguered0/TOM/commit/45e9d133eb8dde9eb01c7d083b191023faa2a3ca))
* **round:** jogador reporta empate ([418b1f9](https://github.com/EduFiguered0/TOM/commit/418b1f9d91b39cea38038dd7a094ff649b6e1985))
* **web:** responsável cadastra jogadores (Meus jogadores) ([0eae79f](https://github.com/EduFiguered0/TOM/commit/0eae79fb28fcf593a714a3745d503e116ee6e9bd))
* **web:** um cartão por jogador no celular e QR pergunta quem vai jogar ([7f3bbff](https://github.com/EduFiguered0/TOM/commit/7f3bbff4a1fa18e60109df45cbb5fc5b1cca59e1))


### Correções

* **dependentes:** responsável vê a foto do filho e informa o Player ID depois ([9d1c885](https://github.com/EduFiguered0/TOM/commit/9d1c885d53a06c4f3f0b3d6c23fd12f7768f19f1))
* **landing:** leituras consistentes, corrida no 1º acesso, intenção sem sobrescrever cadastro, TTL dos consentimentos e loop de login ([3fdc963](https://github.com/EduFiguered0/TOM/commit/3fdc963e427b96b4b4d252b20c19c1285cf22c60))

## [0.7.0](https://github.com/EduFiguered0/TOM/compare/v0.6.0...v0.7.0) (2026-11-17)


### Correções

* classificação com divisões juntas usa só a tabela "Todas" ([5cb7cfa](https://github.com/EduFiguered0/TOM/commit/5cb7cfa21ce866c754cef4f3c8bbb0f423376de1))
* classificação final com divisões juntas mostra só a geral ([cac25af](https://github.com/EduFiguered0/TOM/commit/cac25affa585e39ce7e1f8c322d9f2c474cd7d00))
* pareamento com divisões de idade juntas ([3411b61](https://github.com/EduFiguered0/TOM/commit/3411b612d241cf61bffa3e2ff3741b93ce3e39f8))
* pareamento com divisões de idade juntas (sigla " - SR"/" - ME" após o recorde) ([aad6d65](https://github.com/EduFiguered0/TOM/commit/aad6d65b72bc57bdde8cf6d6394f8349d929f133))
* registro de partida com divisões juntas sem jogadores repetidos ([55f7ba7](https://github.com/EduFiguered0/TOM/commit/55f7ba79e199087408c0ae0a2494fa88882e9337))
* registro de partida com divisões juntas usa só a tabela "Todas" ([1e1d755](https://github.com/EduFiguered0/TOM/commit/1e1d755f04c2986e543f30784884c5989dbbb5f4))


### Manutenção

* release 0.7.0 ([ad9218a](https://github.com/EduFiguered0/TOM/commit/ad9218a582da30d1f67ea59ea83f3a2bcdd97ad3))

## [0.6.0](https://github.com/EduFiguered0/TOM/compare/v0.5.0...v0.6.0) (2026-11-17)


### Novidades

* ADM marca o vencedor com duplo clique no nome, que fica verde ([cfc2167](https://github.com/EduFiguered0/TOM/commit/cfc21676439700a643a5048562e4942907d4ca6d))
* ADM marca o vencedor com duplo clique no nome, que fica verde ([4a137c7](https://github.com/EduFiguered0/TOM/commit/4a137c7f37a8f2eafd6e5b172ec0b5b4fe2a95d6))
* botão Confirmar reportes valida de uma vez as mesas com um reporte só ([ab5363b](https://github.com/EduFiguered0/TOM/commit/ab5363b739b240bac0ee9d629eefde693b956aed))
* botão Confirmar reportes valida de uma vez as mesas com um reporte só ([25ce5b0](https://github.com/EduFiguered0/TOM/commit/25ce5b006d9fdc25490a3caca4c490de6f8c3fbe))
* cores de vitória e derrota nos botões e marca do reporte de cada jogador na lista de mesas ([e0cf402](https://github.com/EduFiguered0/TOM/commit/e0cf4026003aa6607448cfc932c667a0b483d970))
* inscritos com linha laranja ao copiar o Player ID, verde no duplo clique e Desmarcar todos ([1a1eace](https://github.com/EduFiguered0/TOM/commit/1a1eace39f38bd078aa96fc6f0e11cd6be7ad9c8))
* inscritos com linha laranja ao copiar, verde no duplo clique e Desmarcar todos ([16ea641](https://github.com/EduFiguered0/TOM/commit/16ea641836b09240b8becb02cc0ee23eac2958c0))
* jogador reporta só Ganhei ou Perdi, sem placar ([6aaa05e](https://github.com/EduFiguered0/TOM/commit/6aaa05ef0367e7d2d7f92ab85d153fabc998f0a8))
* lista de resultados com todas as mesas no painel lateral ([f21b624](https://github.com/EduFiguered0/TOM/commit/f21b624655896aee87c95f811424f0c438d00b8a))
* lista de resultados com todas as mesas no painel lateral; o ADM decide o vencedor ([7e6ce80](https://github.com/EduFiguered0/TOM/commit/7e6ce808c2e23438a73d61a8366b7cf33b38673d))
* painel mostra Vitória e Derrota no reporte por jogador ([6e6f7b8](https://github.com/EduFiguered0/TOM/commit/6e6f7b8dcc5850563247ebc1e0fe96ad8a8b0f24))
* reingresso do jogador removido ([38e9d9e](https://github.com/EduFiguered0/TOM/commit/38e9d9e7fdc9040961cac4be364573a83b721d7e))
* reingresso do jogador removido e QR liberado após troca do Player ID ([0b2b279](https://github.com/EduFiguered0/TOM/commit/0b2b279be76d3ac26d299227ba0feab0aa554436))
* reporte por jogador em lista com Vitória/Derrota coloridas e marca do reporte na lista de mesas ([3959b87](https://github.com/EduFiguered0/TOM/commit/3959b87906da1ca38690c429d57a47549b8afc7f))
* reporte por jogador sem celular em lista: primeiro nome, Ganhei e Perdi ([405ac5d](https://github.com/EduFiguered0/TOM/commit/405ac5dda0e5e6b261579d7faec913e75ac675c5))


### Correções

* aba Rodada sem os avisos de todas verdes e de vencedor marcado ([df2186a](https://github.com/EduFiguered0/TOM/commit/df2186a4e170d15cbb5715d0601db0bf914e15c2))
* aba Rodada sem os avisos de todas verdes e de vencedor marcado ([11a600b](https://github.com/EduFiguered0/TOM/commit/11a600b2a5164bf57534587509b05806a23c5a5e))
* tipo opcional do onRejoined no MyEventCard ([682b02c](https://github.com/EduFiguered0/TOM/commit/682b02c94e0eff9393314d656631392c897b6b93))

## [0.5.0](https://github.com/EduFiguered0/TOM/compare/v0.4.0...v0.5.0) (2026-10-28)


### Novidades

* ADM corrige os dados do jogador na guia Jogadores, e o jogador é avisado ([864ce52](https://github.com/EduFiguered0/TOM/commit/864ce525d876d75a3e7f7ae084a7db499044fb71))
* ADM corrige os dados do jogador, e o jogador é avisado ([a12da9c](https://github.com/EduFiguered0/TOM/commit/a12da9c980911da9d585894d45c5d0734a835241))
* ADM escolhe o arquivo do torneio do TOM na pasta ([a729742](https://github.com/EduFiguered0/TOM/commit/a729742e0b910f0bde95b3d047922c86e1fa3c26))
* ADM escolhe o arquivo do torneio do TOM na pasta, mesmo com a rodada começada ([521d9c3](https://github.com/EduFiguered0/TOM/commit/521d9c316af244650a2a24d87bb57bda5dbef421))


### Correções

* nas inscrições, torneio mais novo na pasta troca o torneio do evento ([5f8ce5c](https://github.com/EduFiguered0/TOM/commit/5f8ce5c8433370e391882a28e354232214963678))
* nas inscrições, torneio mais novo na pasta troca o torneio do evento ([a16bb73](https://github.com/EduFiguered0/TOM/commit/a16bb7367cfbc4e2603101bf58ff4e72d1b8b923))
* proxy de desenvolvimento aponta para a API de testes atual ([b92aa09](https://github.com/EduFiguered0/TOM/commit/b92aa09b9cefbbecde9cd937d121e99961cf1717))
* proxy de desenvolvimento aponta para a API de testes atual (tom-test-api) ([a6665b8](https://github.com/EduFiguered0/TOM/commit/a6665b81d8d9d8686abe8d1046372e584276086a))

## [0.4.0](https://github.com/EduFiguered0/TOM/compare/v0.3.0...v0.4.0) (2026-10-27)


### Novidades

* botão do Google no padrão escuro oficial, com efeito de hover e clique ([968cf4d](https://github.com/EduFiguered0/TOM/commit/968cf4d529f2c08c8c4df5710045f48e87108eb1))
* botão do Google no padrão oficial ([bec4a20](https://github.com/EduFiguered0/TOM/commit/bec4a20da94b30909950f8383d95a168312aa116))
* nomes legíveis nos recursos AWS (tom-prod-*/tom-test-*) ([01eb289](https://github.com/EduFiguered0/TOM/commit/01eb289e6ae8859cafede4013bfd9eadede3b6a8))
* nomes legíveis nos recursos AWS (tom-prod-*/tom-test-*), stacks renomeadas ([108dbaa](https://github.com/EduFiguered0/TOM/commit/108dbaa432877ed9515826cb5ac823ae1b85c6bc))

## [0.3.0](https://github.com/EduFiguered0/TOM/compare/v0.2.0...v0.3.0) (2026-10-27)


### Novidades

* logo da loja ([b716b02](https://github.com/EduFiguered0/TOM/commit/b716b02d3f14d44c7e1306938a84c1f8a74fa21e))
* logo da loja na espera da TV, na home, no menu e como ícone do site ([7f7e6c6](https://github.com/EduFiguered0/TOM/commit/7f7e6c6c083c329a054e342874ff33709e80ad38))

## [0.2.0](https://github.com/EduFiguered0/TOM/compare/v0.1.0...v0.2.0) (2026-10-27)


### Novidades

* **rodada:** acréscimo da rodada (minutos ou turnos) para as mesas sem resultado, por juiz ou ADM, e na TV ([ef17f56](https://github.com/EduFiguered0/TOM/commit/ef17f567a7de181c9d1f5c78f07326f0f3d66026))
* **tv:** registro de partida do TOM também mostra os resultados entre rodadas (a classificação da mesma rodada prevalece) ([0d56718](https://github.com/EduFiguered0/TOM/commit/0d56718d67c6bbeab256ed728d50cee7291c7f47))
