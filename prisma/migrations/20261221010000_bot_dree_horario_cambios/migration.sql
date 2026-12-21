-- Bot DREE: horario y política de cambios confirmados por San (21/12/2026).
-- Solo reemplaza textos puntuales del prompt; si un texto no está, no cambia nada.
UPDATE `Bot`
SET `promptText` = REPLACE(
      REPLACE(
        REPLACE(
          REPLACE(`promptText`,
            'lunes a sábado de 15:00 a 21:00',
            'lunes a viernes de 14:00 a 22:00'),
          'en un lapso no mayor a dos días de haber recibido tu compra',
          'en un lapso no mayor a 7 días de haber recibido o retirado tu compra'),
        'Interior: tiene dos días (48 horas) desde que recibe el pedido',
        'Interior: tiene 7 días desde que recibe el pedido'),
      '- Los cambios son por única vez y están sujetos a que haya el nuevo talle o modelo.',
      '- Los cambios son por única vez y están sujetos a que haya el nuevo talle o modelo.\n- El envío para hacer el cambio (moto o correo) lo paga el comprador.\n- No hacemos devoluciones de dinero.'),
    `taggingPromptText` = REPLACE(`taggingPromptText`, '@dree.store_', '@dree.street')
WHERE `slug` = 'bot-dree';
