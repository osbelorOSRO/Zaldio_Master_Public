-- Bug encontrado en vivo 2026-08-01: mientras una evaluación de SIMPLIFICA
-- está en curso (esperando a precheck-service), un mensaje del cliente
-- ("Vale que hago?", "Si espero", "Ok") sigue delegándose normalmente a
-- SIMPLIFICA, que responde con un self-loop "Seguimos procesando..." — pero
-- ese commit, sin querer, termina pisando `active_evaluation_id` del
-- checkpoint (bug de serialización en el commit protocol, investigado en
-- vivo). El resultado real de precheck-service llega después y se descarta
-- con reason=NOT_ACTIVE_EVALUATION: la conversación queda colgada para
-- siempre, sin que nada la cierre.
--
-- Solución de raíz (propuesta por el usuario): mientras una evaluación está
-- en curso, ningún mensaje entrante de ese hilo se delega a SIMPLIFICA — se
-- persiste igual (el panel lo ve), pero no dispara ningún commit que pueda
-- interferir. Transversal a los 4 trámites: se activa en el único punto
-- compartido donde se crea cualquier evaluación
-- (SimplificaEvaluationRequestService.requestEvaluation) y se libera en el
-- único punto compartido donde cualquier evaluación llega a estado terminal
-- (SimplificaEvaluationCompletionService.ensureCallback).

ALTER TABLE simplifica_checkpoints
  ADD COLUMN input_gated boolean NOT NULL DEFAULT false;
