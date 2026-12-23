interface FeeItem {
  weight: number;
  unitPrice: number;
}

const calculateFee = (items: FeeItem[]): number => {
  const totalFee = items.reduce((total, item) => {
    return total + item.weight * item.unitPrice;
  }, 0);

  return Number(totalFee.toFixed(2));
};

export default calculateFee;
