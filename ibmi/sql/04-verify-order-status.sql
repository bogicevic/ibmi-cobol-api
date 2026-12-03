BEGIN
    -- The external COBOL procedure uses PARAMETER STYLE GENERAL.
    DECLARE v_outcome CHAR(1) DEFAULT ' ';
    DECLARE v_status CHAR(10) DEFAULT ' ';

    CALL DEMOLIB.GET_ORDER_STATUS('ORD0000002', v_outcome, v_status);
    IF COALESCE(v_outcome, 'E') <> 'F'
        OR COALESCE(v_status, ' ') <> 'SHIPPED' THEN
        SIGNAL SQLSTATE '75001'
            SET MESSAGE_TEXT = 'ORD0000002 should return F and SHIPPED';
    END IF;

    CALL DEMOLIB.GET_ORDER_STATUS('ORD9999999', v_outcome, v_status);
    IF COALESCE(v_outcome, 'E') <> 'N'
        OR v_status IS NULL OR v_status <> ' ' THEN
        SIGNAL SQLSTATE '75002'
            SET MESSAGE_TEXT = 'ORD9999999 should return N and a blank status';
    END IF;
END;
