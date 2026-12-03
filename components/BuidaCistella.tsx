"use client";

import { useEffect } from "react";
import { useCart } from "@/context/cart";

/**
 * No pinta res: en carregar-se buida la cistella. Es munta a la pàgina de
 * comanda confirmada perquè el client no es trobi els mateixos articles ja
 * pagats quan torni a la botiga.
 */
export function BuidaCistella() {
  const { buidar } = useCart();
  useEffect(() => {
    buidar();
  }, [buidar]);
  return null;
}
